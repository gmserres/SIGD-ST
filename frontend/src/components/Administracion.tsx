import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../api/apiError';
import type { ParametrosInstitucionales } from '../api/configuracionInstitucional';
import { EstablecimientosAdmin } from './EstablecimientosAdmin';
import { ConfiguracionInstitucional, ConfiguracionUC } from './expedientes/ConfiguracionInstitucional';
import { ProveedoresAdmin } from './proveedores/ProveedoresAdmin';
import { UsuariosAdmin } from './UsuariosAdmin';
import { PlantillasDocumentales } from './PlantillasDocumentales';

const secciones = {
  parametros: ['Parámetros institucionales', 'Identidad, localidad y ejercicio vigente.'],
  catalogos: ['Catálogos administrativos', 'Establecimientos y proveedores.'],
  fondos: ['Fondos y Unidad de Contratación', 'Consulta y gestión de la Unidad de Contratación.'],
  usuarios: ['Usuarios y plantillas', 'Gestión de accesos y recursos documentales.'],
} as const;
type Seccion = keyof typeof secciones;
type Catalogo = 'establecimientos' | 'proveedores';
type FondoInstitucional = { codigo: string; denominacion: string; operativo: boolean };

export function Administracion({ visible, rol, usuarioId, parametros, alActualizar, actualizarCatalogo, alPendiente }: {
  visible: boolean;
  rol: string;
  usuarioId: string;
  parametros: ParametrosInstitucionales | null;
  alActualizar: (parametros: ParametrosInstitucionales) => void;
  actualizarCatalogo: () => void;
  alPendiente: (pendiente: boolean) => void;
}) {
  const [seccion, setSeccion] = useState<Seccion | null>(null);
  const [visitadas, setVisitadas] = useState<Seccion[]>([]);
  const administrador = rol === 'ADMINISTRADOR';
  const puedeGestionar = administrador || rol === 'SECRETARIO_TECNICO';
  const [catalogo, setCatalogo] = useState<Catalogo>(administrador ? 'establecimientos' : 'proveedores');
  const [catalogosVisitados, setCatalogosVisitados] = useState([catalogo]);
  const [parametrosPendientes, setParametrosPendientes] = useState(false);
  const [ucPendiente, setUcPendiente] = useState(false);
  const [panelFondos, setPanelFondos] = useState<'fondos' | 'uc'>('fondos');
  const [panelUsuarios, setPanelUsuarios] = useState<'usuarios' | 'plantillas'>('usuarios');
  const [ucVisitada, setUcVisitada] = useState(false);
  const [fondos, setFondos] = useState<FondoInstitucional[] | null>(null);
  const [errorFondos, setErrorFondos] = useState(false);
  const consultarFondos = visible && seccion === 'fondos' && panelFondos === 'fondos';
  useEffect(() => {
    if (!consultarFondos) return;
    let vigente = true;
    setErrorFondos(false);
    void apiRequest<FondoInstitucional[]>('/catalogos/fondos-institucionales')
      .then((lista) => { if (vigente) setFondos(lista); })
      .catch(() => { if (vigente) setErrorFondos(true); });
    return () => { vigente = false; };
  }, [consultarFondos]);
  const pendienteActual = seccion === 'parametros' ? parametrosPendientes : seccion === 'fondos' && ucPendiente;
  const titulo = useRef<HTMLHeadingElement>(null);
  const cambiarFoco = useRef(false);

  useEffect(() => alPendiente(parametrosPendientes || ucPendiente), [alPendiente, parametrosPendientes, ucPendiente]);
  useEffect(() => {
    if (!parametrosPendientes && !ucPendiente) return;
    function advertir(evento: BeforeUnloadEvent) {
      evento.preventDefault();
      evento.returnValue = '';
    }
    window.addEventListener('beforeunload', advertir);
    return () => window.removeEventListener('beforeunload', advertir);
  }, [parametrosPendientes, ucPendiente]);
  useEffect(() => {
    if (visible && cambiarFoco.current) {
      titulo.current?.focus();
      cambiarFoco.current = false;
    }
  }, [seccion, visible]);

  function abrir(destino: Seccion | null) {
    if (pendienteActual && !window.confirm('Hay cambios pendientes. ¿Salir de la sección y conservarlos sin guardar?')) return;
    cambiarFoco.current = true;
    setSeccion(destino);
    if (destino && !visitadas.includes(destino)) setVisitadas([...visitadas, destino]);
  }

  function abrirCatalogo(destino: Catalogo) {
    setCatalogo(destino);
    if (!catalogosVisitados.includes(destino)) setCatalogosVisitados([...catalogosVisitados, destino]);
  }

  return <div className="administracion-page" hidden={!visible}>
    {seccion === null ? <section className="card administracion-summary">
      <h3 ref={titulo} tabIndex={-1}>Secciones de Administración</h3>
      <div className="admin-grid">
        {(Object.keys(secciones) as Seccion[]).map((id) => <button key={id} type="button" onClick={() => abrir(id)}>
          <strong>{secciones[id][0]}</strong>
          <span>{secciones[id][1]}</span>
        </button>)}
      </div>
    </section> : <div className="admin-seccion-cabecera">
      <button type="button" className="secondary" onClick={() => abrir(null)}>Volver a Administración</button>
      <h3 ref={titulo} tabIndex={-1}>{secciones[seccion][0]}</h3>
    </div>}
    {visitadas.includes('parametros') && <div hidden={seccion !== 'parametros'}>
      {parametros ? <ConfiguracionInstitucional parametros={parametros} puedeGestionar={puedeGestionar}
        alActualizar={alActualizar} alPendiente={setParametrosPendientes} /> :
        <p className="card" role="status">Los parámetros institucionales no están disponibles.</p>}
    </div>}
    {visitadas.includes('catalogos') && <div hidden={seccion !== 'catalogos'} className="admin-catalogos">
      {administrador && <div role="group" aria-label="Catálogo administrativo" className="proveedores-filtros">
        <button type="button" aria-pressed={catalogo === 'establecimientos'} className={catalogo === 'establecimientos' ? 'active' : ''}
          onClick={() => abrirCatalogo('establecimientos')}>Establecimientos</button>
        <button type="button" aria-pressed={catalogo === 'proveedores'} className={catalogo === 'proveedores' ? 'active' : ''}
          onClick={() => abrirCatalogo('proveedores')}>Proveedores</button>
      </div>}
      {administrador && catalogosVisitados.includes('establecimientos') && <div hidden={catalogo !== 'establecimientos'}>
        <EstablecimientosAdmin actualizarCatalogo={actualizarCatalogo} />
      </div>}
      {catalogosVisitados.includes('proveedores') && <div hidden={catalogo !== 'proveedores'}>
        <ProveedoresAdmin puedeGestionar={puedeGestionar} />
      </div>}
    </div>}
    {visitadas.includes('fondos') && <div hidden={seccion !== 'fondos'}>
      <div className="proveedores-filtros" role="group" aria-label="Fondos y Unidad de Contratación">
        <button type="button" aria-pressed={panelFondos === 'fondos'} className={panelFondos === 'fondos' ? 'active' : ''}
          onClick={() => {
            if (!ucPendiente || window.confirm('Hay cambios pendientes en UC. ¿Conservarlos sin guardar y consultar Fondos?')) setPanelFondos('fondos');
          }}>Fondos</button>
        <button type="button" aria-pressed={panelFondos === 'uc'} className={panelFondos === 'uc' ? 'active' : ''}
          onClick={() => { setPanelFondos('uc'); setUcVisitada(true); }}>Unidad de Contratación</button>
      </div>
      <section className="card admin-fondos" hidden={panelFondos !== 'fondos'}>
        <h4>Fondos</h4>
        {errorFondos ? <p role="alert">No se pudo consultar el catálogo institucional de fondos.</p> :
          fondos ? <table className="admin-fondos-tabla">
            <thead><tr><th scope="col">Código</th><th scope="col">Fondo</th><th scope="col">Circuito en SIGD-ST</th></tr></thead>
            <tbody>{fondos.map((fondo) => <tr key={fondo.codigo}>
              <td>{fondo.codigo}</td><td>{fondo.denominacion}</td>
              <td><span className={fondo.operativo ? 'badge green' : 'badge blue'}>
                {fondo.operativo ? 'Implementado' : 'Pendiente de implementación'}
              </span></td>
            </tr>)}</tbody>
          </table> : <p role="status">Consultando fondos…</p>}
      </section>
      {ucVisitada && <div hidden={panelFondos !== 'uc'}>
        {parametros ? <ConfiguracionUC moneda={parametros.moneda} puedeGestionar={puedeGestionar} alPendiente={setUcPendiente} /> :
          <p className="card" role="status">La configuración institucional requerida para consultar la UC no está disponible.</p>}
      </div>}
    </div>}
    {visible && seccion === 'usuarios' && <>
      {administrador && <>
        <div className="proveedores-filtros" role="group" aria-label="Usuarios y plantillas">
          <button type="button" aria-pressed={panelUsuarios === 'usuarios'} className={panelUsuarios === 'usuarios' ? 'active' : ''}
            onClick={() => setPanelUsuarios('usuarios')}>Usuarios</button>
          <button type="button" aria-pressed={panelUsuarios === 'plantillas'} className={panelUsuarios === 'plantillas' ? 'active' : ''}
            onClick={() => setPanelUsuarios('plantillas')}>Plantillas documentales</button>
        </div>
        <div hidden={panelUsuarios !== 'usuarios'}><UsuariosAdmin usuarioActual={usuarioId} /></div>
      </>}
      {puedeGestionar && (!administrador || panelUsuarios === 'plantillas') && <PlantillasDocumentales />}
      {!puedeGestionar && <p className="card">La gestión de usuarios requiere el rol Administrador.
        La consulta de plantillas requiere el rol Administrador o Secretaría Técnica.</p>}
    </>}
  </div>;
}
