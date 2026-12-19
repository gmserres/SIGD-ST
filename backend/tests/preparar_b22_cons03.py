from argparse import ArgumentParser
import hashlib
from pathlib import Path
from io import BytesIO
from decimal import Decimal
import httpx
from dotenv import dotenv_values
from sqlalchemy import create_engine
from sqlalchemy.engine import make_url
from reportlab.pdfgen.canvas import Canvas

parser = ArgumentParser(description="Prepara B22-CONS-03 únicamente en una instancia de prueba vacía.")
parser.add_argument("directorio", type=Path)
parser.add_argument("--instancia", choices=("manual", "reproduccion"), default="manual")
args = parser.parse_args()
root = args.directorio.resolve()
puerto_pg, puerto_frontend = {"manual": (55437, 5176), "reproduccion": (55438, 5177)}[args.instancia]
assert root.name.startswith('SIGDST-B22-V04-')
url = make_url(dotenv_values(root / 'backend/.env')['SIGD_ST_DATABASE_URL'])
assert (url.host, url.port, url.database) == ('127.0.0.1', puerto_pg, 'sigdst_b22_v04_manual_test')
with create_engine(url, connect_args={'options':'-c default_transaction_read_only=on'}).connect() as db:
    assert db.exec_driver_sql("select current_database(), inet_server_port(), version_num from alembic_version").one() == (url.database, puerto_pg, '20261217_0035')
    assert db.exec_driver_sql('select count(*) from expedientes').scalar_one() == 0, 'El fixture requiere base limpia'

def request(client, method, path, **data):
    response = client.request(method, path, **data)
    if not response.is_success:
        raise RuntimeError(f'{method} {path}: {response.status_code} {response.text}')
    return response.json() if response.content else None

def login(line, role):
    email, password = line.split(': ', 1)[1].split(' / ', 1)
    client = httpx.Client(base_url=f'http://127.0.0.1:{puerto_frontend}/v04-api/', timeout=12)
    token = request(client,'POST','auth/login',json={'email':email,'password':password})
    assert token['usuario']['rol'] == role
    client.headers['Authorization'] = 'Bearer ' + token['access_token']
    return client

def pdf(lines):
    stream=BytesIO()
    canvas=Canvas(stream)
    body=canvas.beginText(44,790)
    for line in lines:
        body.textLine(line)
    canvas.drawText(body)
    canvas.save()
    return stream.getvalue()

cuentas=(root/'acceso-manual.txt').read_text(encoding='utf-8-sig').splitlines()
operador=login(cuentas[1],'SECRETARIO_TECNICO')
admin=login(cuentas[2],'ADMINISTRADOR')

def rechaza(cliente, metodo, ruta, texto=None, codigos=(409,422), **kwargs):
    res = cliente.request(metodo, ruta, **kwargs)
    assert res.status_code in codigos, (metodo,ruta,res.status_code,res.text)
    if texto:
        assert texto.casefold() in res.text.casefold(), res.text
    return res

def caso(serie, anio_expediente, numero_liquidacion, fecha_liquidacion, imputaciones):
    est=next((x for x in request(admin,'GET','catalogos/establecimientos') if x['nombre_abreviado']=='EP DF06 PRUEBA'),None)
    if not est:
        est=request(admin,'POST','catalogos/establecimientos',json={'nombre_completo':'Escuela Primaria Ficticia DF-06','nombre_abreviado':'EP DF06 PRUEBA','tipo':'Escuela Primaria'})
    prov=next((x for x in request(admin,'GET','proveedores') if x['cuit']=='30999999995'),None)
    if not prov:
        prov=request(admin,'POST','proveedores',json={'cuit':'30999999995','razon_social':'PROVEEDOR FICTICIO DF06'})
    sol=next((x for x in request(operador,'GET','solicitudes') if x['numero_solicitud']==f'SOL-2026-V04-{serie}'),None)
    if not sol:
        sol=request(operador,'POST','solicitudes',json={
            'numero_solicitud':f'SOL-2026-V04-{serie}','procedencia':'Mesa de entradas','id_suna':str(999970+serie),
            'fecha_ingreso':'2026-09-01','establecimiento':'EP DF06 PRUEBA','establecimiento_id':est['id'],
            'solicitante':'Responsable ficticio DF-06','motivo':'Reparación de instalación eléctrica — prueba aislada DF-06','prioridad':'NORMAL',
        })
    dec=next((x for x in request(operador,'GET','decisiones') if x['solicitud_intervencion_id']==sol['id_solicitud']),None)
    if not dec:
        dec=request(operador,'POST','decisiones',json={
            'solicitud_intervencion_id':sol['id_solicitud'],'autoridad_decisora':'Cuerpo de Consejeros Escolares',
            'fecha_decision':'2026-09-01','resultado':'Aprobar intervención','fundamento':'Simulación funcional aislada DF-06',
            'fondo_interviniente':'FONDO_COMPENSADOR','usuario_registrante':'Secretaría Técnica aislada DF-06',
        })
    exp=next((x for x in request(operador,'GET','expedientes') if x['numero_interno']==f'033-PRUEBA-V04-{serie}/{anio_expediente}'),None)
    if not exp:
        exp=request(operador,'POST',f"decisiones/{dec['id_decision']}/expedientes",json={
            'numero_interno':f'033-PRUEBA-V04-{serie}/{anio_expediente}',**({'ejercicio': 2026} if anio_expediente == 2026 else {}),
            'contrataciones':[{'proveedor_id':prov['id_proveedor'],'objeto':sol['motivo'],'importe_contratado':'430000.00','fecha':'2026-09-02'}],
        })
    base=f"expedientes/{exp['id']}"
    ctr,=request(operador,'GET',f'contrataciones/{base}/contrataciones')
    for tipo in ['FACTURA','REMITO','CAE','ARCA','ARBA']:
        if not any(d['tipo']==tipo for d in request(operador,'GET',f'{base}/documentos')):
            lines=['DOCUMENTO FICTICIO - PRUEBA DF-06',tipo,'PROVEEDOR FICTICIO DF06 - CUIT 30-99999999-5',
                   'Factura FAC[A]00008-00990601 - 06/09/2026 - $430.000,00',f"Expediente {exp['numero_interno']}"]
            request(operador,'POST',f'{base}/documentos/upload',data={'tipo':tipo},
                    files={'file':(f'{tipo}-ficticio-DF06.pdf',pdf(lines),'application/pdf')})
    if not request(operador,'GET',f'{base}/checklist-fisico'):
        request(operador,'POST',f'{base}/checklist-fisico',json={k:True for k in ('factura','remito_conformidad','cae','arca','arba')})
    if request(operador,'GET',base)['estado']!='VALIDADO':
        request(operador,'POST',f'{base}/validar')
    doc=next((d for d in request(operador,'GET',f'{base}/documentos') if d['tipo']=='OP'),None)
    if not doc:
        payload=pdf([
            'DOCUMENTO FICTICIO - PRUEBA AISLADA DF-06',
            f'Liquidación de Pago Nro.: {numero_liquidacion}',
            f'Fecha Emisión {fecha_liquidacion}',
            *imputaciones,
            'Fondo Fondo Compensador',
            'Razón Social PROVEEDOR FICTICIO DF06',
            'CUIT 30-99999999-5',
            'FAC[A]00008-00990601 06/09/2026 $430.000,00',
            'Monto Total de Facturas $430.000,00',
            'Monto Neto a Pagar $430.000,00',
            'Datos del Pago',
            'Orden de Pago Nro. OP 81/2026',
        ])
        doc=request(operador,'POST',f'{base}/documentos/op',data={'contratacion_id':ctr['id']},
                    files={'file':(f'Liquidacion-sintetica-{numero_liquidacion}.pdf',payload,'application/pdf')})
    if request(operador,'GET',base)['estado']!='VALIDADO':
        request(operador,'POST',f'{base}/validar')
    r=f"{base}/documentos/{doc['id']}"
    if doc['estado_op']!='VIGENTE':
        a=request(operador,'POST',f'{r}/analisis-op')
    else:
        a=request(operador,'GET',f'{r}/analisis-op')
    control=request(operador,'GET',f'{r}/habilitacion-proveedor')
    if control['estado']!='HABILITADO':
        request(operador,'POST',f'{r}/control-proveedor')
    return exp,doc,a,r

def borrador(ruta, numero, fecha=None):
    b=request(operador,'POST',f'{ruta}/disposicion/borrador')
    cambios=dict(version=b['version'], numero_disposicion=numero)
    if fecha:
        cambios['fecha_disposicion']=fecha
    actualizado=request(operador,'PUT',f'{ruta}/disposicion/borrador',json=cambios)
    assert actualizado['numero_disposicion']==numero and actualizado['ejercicio']==2027
    return b,actualizado

def emision(ruta, b, cambios_texto=None):
    texto={k:b[k] for k in ('visto','considerando','dispone')}
    if cambios_texto:
        texto.update(cambios_texto)
    return operador.post(f'{ruta}/disposicion',json={
        'numero_disposicion':b['numero_disposicion'],
        'version_borrador':b['version'],'texto_confirmado':texto,
    })

parametros = 'expedientes/administracion/parametros'
normativa = 'expedientes/administracion/uc'
inicial=request(admin,'GET',parametros)
assert inicial['ejercicio']==2026 and inicial['codigo_distrito']=='033'
config=dict(moneda='ARS',organismo_emisor='Fixture aislado sin validez normativa',
            motivo='Prueba B22-CONS-03',rangos=[dict(limite_inferior=0,limite_superior=10000,
                procedimiento='Factura Conformada',articulo='18',inciso='C',referencia_normativa='Ley 13.981 — fixture de prueba')])
uc26=dict(config,fecha_inicio_vigencia='2026-01-01',fecha_fin_vigencia='2026-12-31',valor_uc=1000,resolucion='UC sintética 2026')
uc27=dict(config,fecha_inicio_vigencia='2027-01-01',fecha_fin_vigencia='2027-12-31',valor_uc=2000,resolucion='UC sintética 2027')
u26=request(admin,'POST',normativa,json=uc26)
rechaza(admin,'POST',normativa,'superpone',json=dict(uc27,fecha_inicio_vigencia='2026-12-31'))
u27=request(admin,'POST',normativa,json=uc27)
assert not request(admin,'GET',normativa,params={'fecha':'2025-12-31'})
assert [x['id_configuracion'] for x in request(admin,'GET',normativa,params={'fecha':'2026-12-31'})]==[u26['id_configuracion']]
assert [x['id_configuracion'] for x in request(admin,'GET',normativa,params={'fecha':'2027-01-01'})]==[u27['id_configuracion']]

exp26, doc26, a26, r26 = caso(1,2026,'2026-990071','31/12/2026',['Ejercicio presupuestario: 2026'])
request(admin,'PUT',parametros,json=dict(inicial,ejercicio=2027,motivo='Transición sintética a 2027'))
assert request(operador,'GET',parametros)['ejercicio']==2027
exp27, doc27, a27, r27=caso(2,2027,'2027-990071','01/01/2027',['Ejercicio presupuestario: 2027'])
actual26=request(operador,'GET',f"expedientes/{exp26['id']}")
assert (actual26['ejercicio'],actual26['numero_interno'])==(2026,exp26['numero_interno']) and exp27['ejercicio']==2027
hist=request(admin,'GET','expedientes/administracion/configuracion/historial')
[cambio]=[a for a in hist if a['accion']=='PARAMETROS']
assert cambio['anterior']['ejercicio']==2026 and cambio['nuevo']['ejercicio']==2027 and cambio['usuario_id']
print('V02: ejercicios 2026 y 2027 coexisten; cambio auditado.')
for a,n,v,u,r in ((a26,430,1000,u26,r26),(a27,215,2000,u27,r27)):
    assert (Decimal(a['cantidad_uc']),Decimal(a['valor_uc']),a['contexto_uc']['id_configuracion'])==(Decimal(n),Decimal(v),u['id_configuracion'])
    assert request(operador,'GET',f'{r}/disposicion/habilitacion')['habilitada']
assert request(operador,'GET',f'{r26}/analisis-op')['contexto_uc']==a26['contexto_uc']
print('V03: 31/12/26 UC 1000 (430 UC); 01/01/27 UC 2000 (215 UC); solapamiento rechazado.')

inicial_b,b=borrador(r26,'990071/2027','2027-01-02')
assert inicial_b['fecha_disposicion']=='2026-12-31' and b['fecha_disposicion']=='2027-01-02'
assert b['ejercicio_imputacion']==2026
rechaza(operador,'PUT',f'{r26}/disposicion/borrador','informado',json={'version':b['version'],'ejercicio_imputacion':2027})
exp_f,doc_f,af,rf=caso(3,2026,'2026-990073','31/12/2026',[])
assert af['ejercicio_imputacion'] is None
_,sin=borrador(rf,'990073/2027')
falla=emision(rf,sin)
assert falla.status_code==409 and 'imputación' in falla.text, falla.text
exp_c,doc_c,ac,rc=caso(4,2026,'2026-990074','31/12/2026',['Ejercicio presupuestario: 2026','Ejercicio presupuestario: 2027'])
assert ac['ejercicio_imputacion'] is None
_,ambiguo=borrador(rc,'990074/2027')
assert emision(rc,ambiguo).status_code==409
preview=request(operador,'GET',f'{r26}/disposicion/borrador/vista-previa')
assert 'Ejercicio Año **2026**' in preview['texto']
acto_res=emision(r26,b)
assert acto_res.status_code==201, acto_res.text
acto=acto_res.json()
assert (acto['ejercicio'],acto['ejercicio_imputacion'],acto['fecha_disposicion'],acto['contexto_uc']['fecha_op'],Decimal(acto['valor_uc_aplicado']))==(2027,2026,'2027-01-02','2026-12-31',Decimal(1000))
assert 'Ejercicio Año **2026**' in acto['texto_emitido']
print('V04: fecha editada, imputación 2026 y acto 2027; ausente, ambigua y discordante bloqueadas.')

descarga=f"disposiciones/{acto['id_disposicion']}/descargar"
def estado_emitido():
    ep=f"expedientes/{exp26['id']}"
    datos=[request(operador,'GET',u) for u in (f'{r26}/disposicion',f'{r26}/disposicion/borrador',f'{ep}/historial',f'{ep}/documentos',f'contrataciones/{ep}/economia')]
    word=operador.get(descarga)
    word.raise_for_status()
    return datos,hashlib.sha256(word.content).hexdigest()
antes=estado_emitido()
rechaza(operador,'POST',f"contrataciones/ordenes-pago/{doc26['id']}/invalidacion",'emitida',json={'motivo':'Operación rechazada en fixture'})
assert estado_emitido()==antes
print('V05: invalidar liquidación emitida rechazado; estado, vínculo, economía e historial intactos.')
rechaza(operador,'PUT',f'{r26}/disposicion/borrador',json={'version':antes[0][1]['version'],'visto':'Cambio no autorizado'})
rechaza(operador,'POST',f'{r26}/disposicion/borrador',params={'regenerar':True,'version':antes[0][1]['version'],'confirmar_reemplazo':True})
assert estado_emitido()==antes
print('V06: edición y regeneración rechazadas; SHA-256 del fixture',antes[1])

# Check that the final server guard also rejects a saved but discordant article.
inicial_27,b27=borrador(r27,'990072/2027')
assert 'Ejercicio Año **2027**' in b27['dispone']
discordante=request(operador,'PUT',f'{r27}/disposicion/borrador',json={
    'version':b27['version'],
    'dispone':b27['dispone'].replace('Ejercicio Año **2027**','Ejercicio Año **2026**',1),
})
rechazo_articulo=emision(r27,discordante)
assert rechazo_articulo.status_code==409 and 'artículo 4' in rechazo_articulo.text, rechazo_articulo.text
assert operador.get(f'{r27}/disposicion').status_code==404
print('V04: artículo 4° discordante guardado como borrador, emisión rechazada.')

exp_m,doc_m,am,rm = caso(5,2026,'2026-990075','31/12/2026',['Ejercicio presupuestario: 2026'])
_,manual=borrador(rm,'990075/2027','2027-01-02')
assert manual['ejercicio_imputacion']==2026 and request(operador,'GET',f'{rm}/disposicion/habilitacion')['habilitada']
assert operador.get(f'{rm}/disposicion').status_code==404
print('Manual:', exp_m['numero_interno'],exp_m['id'],doc_m['id'],manual['numero_disposicion'],manual['version'])
