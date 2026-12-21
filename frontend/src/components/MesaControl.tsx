import { useEffect, useState } from 'react';
import { ClipboardList, FileSignature, FolderOpen, ListChecks } from 'lucide-react';
import { authenticatedFetch } from '../api/auth';
import { API_URL } from '../api/config';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from '../utils/fechas';
import { etiquetaFondoInterviniente } from '../utils/fondos';
import { Button, CompactTable, Notice } from './ui';

export type DestinoMesa = {
  codigo: string;
  documento_op_id: string | null;
  circuito_legacy: boolean;
};

export type ReferenciaMesa = {
  id: string;
  tipo: 'solicitud' | 'expediente';
  numero: string;
  destino?: DestinoMesa | null;
};

const indicadores = [
  ['solicitudes', 'Solicitudes pendientes de decisión', ClipboardList],
  ['activos', 'Expedientes activos', FolderOpen],
  ['validacion', 'Expedientes pendientes de validación', ListChecks],
  ['disposiciones', 'Expedientes con disposiciones pendientes', FileSignature],
] as const;

type FiltroIndicador = typeof indicadores[number][0];

type Respuesta = {
  indicadores: Record<FiltroIndicador, number>;
  trabajos: (ReferenciaMesa & {
    id_suna: string | null; establecimiento: string | null; concepto: string | null;
    fondo: string | null; prioridad: string | null; estado: string; antiguedad: number;
    accion_etiqueta: string;
  })[];
  alertas: (ReferenciaMesa & { categoria: string; causa: string })[];
  actividad: (ReferenciaMesa & {
    evento_id: string; operacion: string; usuario: string | null; registrado_en: string | null;
    fecha_administrativa: string | null;
  })[];
  fondos: string[];
  prioridades: string[];
  acciones: Record<string, string>;
  total: number;
  por_pagina: number;
};

const iniciales = {
  indicador: '', tipo: '', fondo: '', prioridad: '', accion: '', buscar: '', orden: 'prioridad_recientes', pagina: '1',
};
const tipoVisible = (tipo: ReferenciaMesa['tipo']) => tipo === 'solicitud' ? 'Solicitud' : 'Expediente';
const prioridadVisible = (valor: string) => valor.charAt(0).toUpperCase() + valor.slice(1).toLowerCase();

export function MesaControl({ visible, abrir, etiquetaEstado, restaurarPosicion }: {
  visible: boolean;
  abrir: (referencia: ReferenciaMesa, historial?: boolean) => void;
  etiquetaEstado: (estado: string) => string;
  restaurarPosicion: () => void;
}) {
  const [filtros, setFiltros] = useState(iniciales);
  const [edicionBusqueda, setEdicionBusqueda] = useState('');
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [situacion, setSituacion] = useState<'cargando' | 'lista' | 'error'>('cargando');
  const [refresco, setRefresco] = useState(0);

  useEffect(() => {
    const listener = () => setRefresco((actual) => actual + 1);
    window.addEventListener('sigd-st:api-mutated', listener);
    return () => window.removeEventListener('sigd-st:api-mutated', listener);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const control = new AbortController();
    setSituacion('cargando');
    const query = new URLSearchParams(Object.entries(filtros).filter(([, valor]) => valor));
    query.set('por_pagina', '8');
    void authenticatedFetch(`${API_URL}/mesa-control?${query}`, { signal: control.signal, cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const leidos: Respuesta = await res.json();
        if (control.signal.aborted) return;
        const ultima = Math.max(1, Math.ceil(leidos.total / leidos.por_pagina));
        if (Number(filtros.pagina) > ultima) {
          setFiltros((actual) => ({ ...actual, pagina: String(ultima) }));
          return;
        }
        setDatos(leidos);
        setSituacion('lista');
      }).catch(() => {
        if (!control.signal.aborted) setSituacion('error');
      });
    return () => control.abort();
  }, [filtros, visible, refresco]);

  useEffect(() => {
    if (datos) restaurarPosicion();
  }, [datos, restaurarPosicion]);

  function aplicar(campo: keyof typeof iniciales, valor: string) {
    setFiltros((actual) => ({ ...actual, pagina: '1', [campo]: valor }));
  }

  function limpiar() {
    setEdicionBusqueda('');
    setFiltros(iniciales);
  }

  function elegirIndicador(clave: FiltroIndicador) {
    setEdicionBusqueda('');
    setFiltros({ ...iniciales, orden: filtros.orden, indicador: filtros.indicador === clave ? '' : clave });
  }

  function filtro(campo: 'tipo' | 'fondo' | 'prioridad' | 'accion' | 'orden', label: string, opciones: [string, string][]) {
    return <label>{label}
      <select value={filtros[campo]} onChange={(e) => aplicar(campo, e.target.value)}>
        {opciones.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
      </select>
    </label>;
  }

  return <div hidden={!visible}>
    <div className="control-desk mesa-general">
      <section className="control-indicators" aria-label="Indicadores operativos">
        {indicadores.map(([clave, titulo, Icono]) => (
          <button type="button" className="control-indicator" key={clave}
            aria-pressed={filtros.indicador === clave} onClick={() => elegirIndicador(clave)}>
            <span className="control-indicator-icon"><Icono aria-hidden="true" /></span>
            <span><strong>{situacion === 'lista' ? datos?.indicadores[clave] : '—'}</strong><small>{titulo}</small></span>
          </button>
        ))}
      </section>

      <section className="card mesa-bandeja" aria-labelledby="mesa-bandeja">
        <div className="card-title">
          <h3 id="mesa-bandeja">Bandeja de trabajo</h3>
          {situacion === 'lista' && <span className="muted">{datos?.total ?? 0} resultados</span>}
        </div>
        <form className="mesa-filtros" onSubmit={(e) => { e.preventDefault(); aplicar('buscar', edicionBusqueda.trim()); }}>
          <div className="mesa-busqueda">
            <label>Buscar
              <input type="search" value={edicionBusqueda} maxLength={180} placeholder="Número, ID SUNA, liquidación, establecimiento o motivo"
                onChange={(e) => setEdicionBusqueda(e.target.value)} />
            </label>
            <Button type="submit">Buscar</Button>
          </div>
          {filtro('tipo', 'Tipo de trámite', [['', 'Todos'], ['solicitud', 'Solicitud'], ['expediente', 'Expediente']])}
          {filtro('fondo', 'Fondo', [['', 'Todos'], ['sin_fondo', 'Sin definir'],
            ...(datos?.fondos ?? []).map((item): [string, string] => [item, etiquetaFondoInterviniente(item)])])}
          {filtro('prioridad', 'Prioridad', [['', 'Todas'], ['sin_prioridad', 'Sin informar'],
            ...(datos?.prioridades ?? []).map((item): [string, string] => [item, prioridadVisible(item)])])}
          {filtro('accion', 'Próxima acción', [['', 'Todas'], ...Object.entries(datos?.acciones ?? {})])}
          {filtro('orden', 'Orden', [['prioridad_recientes', 'Prioridad y creación reciente'], ['prioridad', 'Prioridad y antigüedad'], ['antiguos', 'Más antiguos'], ['recientes', 'Más recientes']])}
          <Button onClick={limpiar}>Limpiar filtros</Button>
        </form>
        {situacion === 'cargando' && <p className="empty" role="status">Cargando trabajo operativo…</p>}
        {situacion === 'error' && <Notice tone="danger" title="No se pudo consultar la Mesa de Control.">
          <Button onClick={() => setRefresco((actual) => actual + 1)}>Reintentar</Button>
        </Notice>}
        {situacion === 'lista' && datos && (datos.trabajos.length === 0 ?
          <p className="empty">No hay trámites pendientes con los filtros aplicados.</p> :
          <>
            <CompactTable caption="Trabajo administrativo pendiente">
              <thead><tr><th>Identificación</th><th>Establecimiento</th><th>Motivo o concepto</th><th>Fondo</th>
                <th>Prioridad</th><th>Estado</th><th>Próxima acción</th><th>Antigüedad</th><th>Acceso</th></tr></thead>
              <tbody>{datos.trabajos.map((tarea) => <tr key={`${tarea.tipo}-${tarea.id}`}>
                <td><small>{tipoVisible(tarea.tipo)}</small><strong className="mesa-numero" title={tarea.numero}>{tarea.numero}</strong>
                  {tarea.id_suna && <small>SUNA {tarea.id_suna}</small>}</td>
                <td>{tarea.establecimiento || 'Sin informar'}</td><td>{tarea.concepto || 'Sin informar'}</td>
                <td>{etiquetaFondoInterviniente(tarea.fondo)}</td>
                <td>{tarea.prioridad ? prioridadVisible(tarea.prioridad) : 'Sin informar'}</td>
                <td>{etiquetaEstado(tarea.estado)}</td><td>{tarea.accion_etiqueta}</td>
                <td>{tarea.antiguedad} {tarea.antiguedad === 1 ? 'día' : 'días'}</td>
                <td><Button aria-label={`Abrir ${tarea.numero}`} onClick={() => abrir(tarea)}>Abrir</Button></td>
              </tr>)}</tbody>
            </CompactTable>
            {datos.total > datos.por_pagina && <div className="mesa-paginas">
              <Button disabled={filtros.pagina === '1'} onClick={() => aplicar('pagina', String(Number(filtros.pagina) - 1))}>Anterior</Button>
              <span>Página {filtros.pagina} de {Math.ceil(datos.total / datos.por_pagina)}</span>
              <Button disabled={Number(filtros.pagina) * datos.por_pagina >= datos.total}
                onClick={() => aplicar('pagina', String(Number(filtros.pagina) + 1))}>Siguiente</Button>
            </div>}
          </>)}
      </section>

      <div className="control-secondary-grid">
        <section className="card mesa-resumen"><h3>Alertas</h3>
          {situacion === 'error' ? <p className="empty">Alertas no disponibles.</p> :
            situacion === 'cargando' ? <p className="empty">Cargando alertas…</p> :
            !datos?.alertas.length ? <p className="empty">No hay alertas vigentes.</p> :
              <ul>{datos.alertas.map((alerta) => <li key={`${alerta.tipo}-${alerta.id}`}>
                <button className="link" type="button" onClick={() => abrir(alerta)}>{alerta.numero}</button>
                <span className="badge">{alerta.categoria}</span><p>{alerta.causa}</p>
              </li>)}</ul>}
        </section>
        <section className="card mesa-resumen"><h3>Actividad reciente</h3>
          {situacion === 'error' ? <p className="empty">Actividad no disponible.</p> :
            situacion === 'cargando' ? <p className="empty">Cargando actividad…</p> :
            !datos?.actividad.length ? <p className="empty">No hay actuaciones registradas.</p> :
              <ul>{datos.actividad.map((evento) => <li key={`${evento.tipo}-${evento.evento_id}`}>
                <strong>{evento.operacion}</strong>
                <button className="link" type="button" onClick={() => abrir(evento, true)}>{evento.numero}</button>
                <p>{evento.registrado_en ? formatearFechaHoraArgentina(evento.registrado_en) :
                  `${formatearFechaArgentina(evento.fecha_administrativa)} · Hora no registrada`}
                  {' · '}{evento.usuario || 'Usuario no informado'}</p>
              </li>)}</ul>}
        </section>
      </div>
    </div>
  </div>;
}
