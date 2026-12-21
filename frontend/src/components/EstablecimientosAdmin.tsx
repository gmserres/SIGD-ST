import { useEffect, useId, useState } from 'react';
import { apiRequest } from '../api/apiError';
import { Button, CompactTable, Field, Modal, Notice } from './ui';

const ruta = '/catalogos/establecimientos';
const prefijos: Record<string, string> = {"Jardín Maternal":"JM","Jardín de Infantes Rural":"JIR","Jardín de Infantes":"JI","Centro de Atención Temprana":"CEAT","Escuela Primaria":"EP","Centro Educativo Complementario":"CEC","Escuela Especial":"EE","Escuela de Adultos":"EEA","Escuela Secundaria":"EES","Escuela Secundaria Técnica":"EEST","Escuela Secundaria Agraria":"EESA","Centro Educativo para la Producción Total":"CEPT","Centro Educativo de Nivel Secundario":"CENS","Escuela de Artística":"EA"};
const opciones: Record<string, string[]> = {
 tipo: [...Object.keys(prefijos), 'Instituto Superior'],
 nivel: ['Inicial','Primario','Secundario','Multinivel','Superior'],
 localidad: ['Miramar','C. N. Otamendi','Mechongué','Mar del Sur'],
 ambito: ['Urbano','Rural'],
};
const campos = [
  ['clave_provincial','Clave Provincial'], ['cuee','CUEE'], ['nombre_completo','Denominación'],
  ['tipo','Tipo'], ['numero','Número'], ['nombre_abreviado','Identificación abreviada'], ['nivel','Nivel'],
  ['direccion','Dirección'], ['localidad','Localidad'], ['ambito','Ámbito'],
] as const;
type Datos = Record<typeof campos[number][0], string>;
export type Establecimiento = { [K in keyof Datos]: string | null } & { id: string; activo: boolean; nombre_abreviado: string };
type Importacion = { validas: number; guardadas: number; errores: { fila: number; mensaje: string }[]; huella: string; advertencias?: { fila: number; mensaje: string }[]; vista_previa?: Datos[] };

const vacio: Datos = { clave_provincial: '', cuee: '', nombre_completo: '', nombre_abreviado: '', tipo: '', numero: '', nivel: '', direccion: '', localidad: '', ambito: '' };
const mensaje = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.';
const coincide = (fila: Establecimiento, consulta: string) => [
  fila.clave_provincial, fila.cuee, fila.nombre_abreviado, fila.nombre_completo, fila.tipo,
].some((texto) => (texto ?? '').toLocaleLowerCase('es').includes(consulta.trim().toLocaleLowerCase('es')));

export function SelectorEstablecimiento({ filas, id, valor, actualizar, obligatorio }: {
  filas: Establecimiento[]; id?: string; valor: string; actualizar: (valor: string) => void; obligatorio?: boolean;
}) {
  const [buscar, setBuscar] = useState('');
  const opciones = filas.filter((fila) => fila.activo && (fila.id === valor || coincide(fila, buscar)));
  return <>
    <label>Buscar en el catálogo
      <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
    </label>
    <select id={id} required={obligatorio} aria-label={id ? undefined : "Establecimiento"} value={valor} onChange={(e) => actualizar(e.target.value)}>
      <option value="">{opciones.length ? 'Seleccionar establecimiento' : 'Sin establecimientos disponibles'}</option>
      {opciones.map((fila) => <option key={fila.id} value={fila.id}>{fila.nombre_abreviado} · {fila.clave_provincial}</option>)}
    </select>
  </>;
}

export function EstablecimientosAdmin({ actualizarCatalogo }: { actualizarCatalogo: () => void }) {
  const [filas, setFilas] = useState<Establecimiento[]>([]);
  const [buscar, setBuscar] = useState('');
  const [detalle, setDetalle] = useState<Establecimiento>();
  const [filtros, setFiltros] = useState({ tipo: '', localidad: '', estado: '', pendientes: false });
  const visibles = filas.filter((f) => coincide(f, buscar) && (!filtros.tipo || f.tipo === filtros.tipo)
    && (!filtros.localidad || f.localidad === filtros.localidad)
    && (!filtros.estado || f.activo === (filtros.estado === 'Activo'))
    && (!filtros.pendientes || campos.some(([campo]) => campo !== 'numero' && !f[campo])));
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [editor, setEditor] = useState<{ id?: string; datos: Datos; activo?: boolean }>();
  const [archivo, setArchivo] = useState<File>();
  const [mostrarImportacion, setMostrarImportacion] = useState(false);
  const importacionId = useId();
  const [revision, setRevision] = useState<Importacion>();
  const [procesando, setProcesando] = useState(false);

  async function cargar() {
    setCargando(true);
    try {
      setFilas(await apiRequest<Establecimiento[]>(`${ruta}/administracion`));
    } catch (error) {
      setError(mensaje(error));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { void cargar(); }, []);

  async function operar(operacion: () => Promise<void>) {
    setProcesando(true);
    setError('');
    setAviso('');
    try {
      await operacion();
    } catch (error) {
      setError(mensaje(error));
    } finally {
      setProcesando(false);
    }
  }

  async function actualizar() {
    await cargar();
    actualizarCatalogo();
  }

  async function importar(confirmacion?: string) {
    if (!archivo) return;
    const datos = new FormData();
    datos.set('archivo', archivo);
    if (confirmacion) datos.set('confirmacion', confirmacion);
    const respuesta = await apiRequest<Importacion>(`${ruta}/importacion`, { method: 'POST', body: datos });
    setRevision(respuesta);
    if (respuesta.guardadas) {
      setAviso(`Se incorporaron ${respuesta.guardadas} establecimientos.`);
      setArchivo(undefined);
      setRevision(undefined);
      await actualizar();
    }
  }

  return <section className="card" aria-label="Administración de establecimientos">
    <div className="card-title admin-catalogo-cabecera"><h3>Establecimientos</h3>
      <div className="admin-acciones">
        <button type="button" className="secondary" aria-expanded={mostrarImportacion} aria-controls={importacionId}
          onClick={() => setMostrarImportacion(!mostrarImportacion)}>Importar desde CSV</button>
        <button type="button" className="primary" onClick={() => { setError(''); setEditor({ datos: vacio }); }}
          disabled={procesando}>+ Nuevo establecimiento</button>
      </div>
    </div>
    {error && !editor && <Notice title={error} tone="danger" />}
    {aviso && <Notice title={aviso} tone="success" />}
    <div id={importacionId} hidden={!mostrarImportacion}>
      <Field label="Archivo CSV UTF-8">{(props) =>
        <input {...props} type="file" accept=".csv,text/csv" disabled={procesando}
          onChange={(e) => { setArchivo(e.target.files?.[0]); setRevision(undefined); }} />
      }</Field>
      <div className="ds-actions">
        <Button disabled={!archivo || procesando} onClick={() => void operar(() => importar())}>Validar archivo</Button>
        {revision && !revision.errores.length && <Button variant="primary" disabled={procesando}
          onClick={() => void operar(() => importar(revision.huella))}>Confirmar carga de {revision.validas} establecimientos</Button>}
      </div>
      {revision && <div role="status">
        <p>{revision.validas} filas válidas, {revision.errores.length} filas con errores.</p>
        <p>{revision.advertencias?.length ?? 0} advertencias.</p>
        <details><summary>Vista previa de hasta 20 filas</summary><ul>
          {revision.vista_previa?.map((fila, i) => <li key={i}>{fila.clave_provincial} · {fila.cuee || 'CUEE pendiente'} · {fila.nombre_abreviado}</li>)}
        </ul></details>
        <ul>{revision.advertencias?.map(a => <li key={a.fila + a.mensaje}>Fila {a.fila}. {a.mensaje}</li>)}</ul>
        <ul>{revision.errores.map((error) => <li key={error.fila}>Fila {error.fila}. {error.mensaje}</li>)}</ul>
      </div>}
    </div>
    <Field label="Buscar por código, nombre o tipo">{(props) =>
      <input {...props} type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
    }</Field>
    <p>Registrados {filas.length} · Urbanos {filas.filter(f => f.ambito === 'Urbano').length} · Rurales {filas.filter(f => f.ambito === 'Rural').length}</p>
    <div className="establecimiento-filtros">
      {(['tipo','localidad','estado'] as const).map(campo => <label key={campo}>
        {{tipo:'Tipo', localidad:'Localidad', estado:'Estado'}[campo]}
        <select value={filtros[campo]} onChange={e => setFiltros({...filtros,[campo]:e.target.value})}>
          <option value="">Todos</option>
          {(campo === 'estado' ? ['Activo','Inactivo'] : [...new Set(filas.map(f => f[campo]).filter(Boolean))])
            .map(valor => <option key={valor}>{valor}</option>)}
        </select>
      </label>)}
      <label><input type="checkbox" checked={filtros.pendientes} onChange={e => setFiltros({...filtros, pendientes:e.target.checked})} /> Datos pendientes</label>
    </div>
    {cargando ? <p role="status">Cargando establecimientos…</p> :
      <CompactTable caption="Catálogo institucional">
        <thead><tr><th>Clave Provincial</th><th>CUEE</th><th>Establecimiento</th><th>Localidad</th><th>Estado</th><th>Acciones</th></tr></thead>
        <tbody>
          {visibles.map((fila) => <tr key={fila.id}>
            <td>{fila.clave_provincial || "Pendiente"}</td><td>{fila.cuee || "Pendiente"}</td><td><strong>{fila.nombre_abreviado}</strong><br />{fila.nombre_completo}</td>
            <td>{fila.localidad}</td><td>{fila.activo ? 'Activo' : 'Inactivo'}</td>
            <td><Button onClick={() => setDetalle(fila)}>Consultar</Button> <Button disabled={procesando} onClick={() => {
              setError('');
              const datos = { ...vacio };
              for (const [clave] of campos) datos[clave] = fila[clave] ?? '';
              setEditor({ id: fila.id, datos, activo: fila.activo });
            }}>Editar</Button>{' '}
              <Button disabled={procesando} onClick={() => void operar(async () => {
                await apiRequest(`${ruta}/${fila.id}/estado`, {
                  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ activo: !fila.activo }),
                });
                await actualizar();
              })}>{fila.activo ? 'Desactivar' : 'Reactivar'}</Button></td>
          </tr>)}
          {!visibles.length && <tr><td colSpan={6}>Sin establecimientos para esta búsqueda.</td></tr>}
        </tbody>
      </CompactTable>}
    <Modal title="Detalle del establecimiento" open={Boolean(detalle)} onRequestClose={() => setDetalle(undefined)}>
      {detalle && <dl>{campos.map(([clave, etiqueta]) => <div key={clave}><dt>{etiqueta}</dt><dd>{detalle[clave] || 'Pendiente'}</dd></div>)}
        <dt>Estado</dt><dd>{detalle.activo ? 'Activo' : 'Inactivo'}</dd></dl>}
      <Button onClick={() => setDetalle(undefined)}>Cerrar</Button>
    </Modal>
    <Modal title={editor?.id ? 'Editar establecimiento' : 'Nuevo establecimiento'} open={Boolean(editor)} wide
      onRequestClose={() => { if (!procesando) setEditor(undefined); }}>
      {editor && <form onSubmit={(e) => {
        e.preventDefault();
        void operar(async () => {
          await apiRequest(editor.id ? `${ruta}/${editor.id}` : ruta, {
            method: editor.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...editor.datos, numero: editor.datos.numero || null, activo: editor.activo }),
          });
          setEditor(undefined);
          await actualizar();
        });
      }}>
        {error && <Notice title={error} tone="danger" />}
        {([['Identificación institucional', campos.slice(0, 7)], ['Ubicación del establecimiento', campos.slice(7)]] as const)
          .map(([titulo, grupo]) => <fieldset className="establecimiento-form" key={titulo}><legend>{titulo}</legend>
            {grupo.map(([clave, label]) => <div key={clave} className={clave === 'nombre_completo' || clave === 'direccion' ? 'establecimiento-ancho' : undefined}>
              <Field label={label}>{(props) => {
                const valor = editor.datos[clave];
                const cambiar = (nuevo: string) => {
                  const datos = { ...editor.datos, [clave]: nuevo };
                  const anterior = prefijos[editor.datos.tipo];
                  const prefijo = prefijos[datos.tipo];
                  if ((clave === 'tipo' || clave === 'numero') && prefijo && /^\d+$/.test(datos.numero)
                    && (!datos.nombre_abreviado || datos.nombre_abreviado === anterior + ' N° ' + editor.datos.numero)) {
                    datos.nombre_abreviado = prefijo + ' N° ' + datos.numero;
                  }
                  setEditor({ ...editor, datos });
                };
                const items = opciones[clave];
                return items ? <select {...props} value={valor} required={clave === 'tipo'} onChange={e => cambiar(e.target.value)}>
                  <option value="">Seleccionar</option>
                  {valor && !items.includes(valor) && <option>{valor}</option>}
                  {items.map(item => <option key={item}>{item}</option>)}
                </select> : <input {...props} value={valor} required={clave === 'nombre_completo' || clave === 'nombre_abreviado'}
                  placeholder={clave === 'clave_provincial' ? 'Ej. 033PP005' : clave === 'cuee' ? 'Ej. 60386800' : undefined}
                  onChange={e => cambiar(e.target.value)} />;
              }}</Field>
            </div>)}
            {titulo === 'Ubicación del establecimiento' && <label>Estado
              <select value={editor.activo === false ? 'inactivo' : 'activo'}
                disabled={!editor.id} onChange={e => setEditor({ ...editor, activo: e.target.value === 'activo' })}>
                <option value="activo">Activo</option><option value="inactivo">Inactivo</option>
              </select>
            </label>}
          </fieldset>)}
        <div className="ds-actions"><Button disabled={procesando} onClick={() => setEditor(undefined)}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={procesando}>Guardar</Button></div>
      </form>}
    </Modal>
  </section>;
}
