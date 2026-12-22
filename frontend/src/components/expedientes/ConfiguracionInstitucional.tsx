import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatearFechaHoraArgentina } from '../../utils/fechas';
import { apiRequest } from '../../api/apiError';
import { rutaConfiguracion } from '../../api/configuracionInstitucional';
import type { ParametrosInstitucionales } from '../../api/configuracionInstitucional';

type UC = { id_configuracion: string; valor_uc: string; moneda: string; resolucion: string; organismo_emisor: string; estado: string;
  fecha_inicio_vigencia: string; fecha_fin_vigencia: string | null };
type Actuacion = {
  accion: string; registrada_en: string; usuario_id: string; usuario_nombre?: string | null; motivo: string;
  anterior: { fecha_fin_vigencia?: string | null } | null; nuevo: { fecha_fin_vigencia?: string | null };
};


const campos = {
  organismo: 'Denominación', codigo_distrito: 'Código de distrito', distrito: 'Distrito', localidad: 'Localidad de emisión',
  provincia: 'Provincia', dependencia: 'Dependencia', moneda: 'Moneda', zona_horaria: 'Zona horaria',
} as const;
const camposUC = { resolucion: 'Normativa', valor_uc: 'Valor de la UC', fecha_inicio_vigencia: 'Fecha desde',
  organismo_emisor: 'Organismo emisor' } as const;
const ucVacia = { valor_uc: '', resolucion: '', organismo_emisor: '', fecha_inicio_vigencia: '' };
type PlanUC = {
  anterior: UC | null; fecha_fin_anterior: string | null;
  nuevo: typeof ucVacia & { moneda: string }; fecha_institucional: string;
};
const fechaVisible = (fecha: string | null) => fecha?.split('-').reverse().join('/') ?? 'Sin vencimiento';
const valorVisible = (valor: string, moneda: string) =>
  new Intl.NumberFormat('es-AR', moneda === 'ARS' ? {
    style: 'currency', currency: moneda, minimumFractionDigits: 2, maximumFractionDigits: 4,
  } : { maximumFractionDigits: 4 }).format(Number(valor)) + (moneda === 'ARS' ? '' : ' ' + moneda);
const opciones = (method: string, body: object) => ({ method, body: JSON.stringify(body) });

export function ConfiguracionInstitucional({ parametros, puedeGestionar, alActualizar, alPendiente }: {
  parametros: ParametrosInstitucionales; puedeGestionar: boolean;
  alActualizar: (nuevos: ParametrosInstitucionales) => void; alPendiente: (pendiente: boolean) => void;
}) {
  const [borrador, setBorrador] = useState<ParametrosInstitucionales | null>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const datos = borrador ?? parametros;
  const formularioId = useId();
  const pendiente = borrador !== null && (JSON.stringify(borrador) !== JSON.stringify(parametros) || Boolean(motivo));
  useEffect(() => alPendiente(pendiente || ocupado), [alPendiente, ocupado, pendiente]);

  function cancelar() {
    if (pendiente && !window.confirm('¿Descartar los cambios pendientes de los parámetros?')) return;
    setBorrador(null);
    setMotivo('');
    setError('');
  }

  async function ejecutar(operacion: () => Promise<void>) {
    setOcupado(true); setError(''); setMensaje('');
    try { await operacion(); }
    catch (causa) { setError(causa instanceof Error ? causa.message : 'No se pudo completar la operación.'); }
    finally { setOcupado(false); }
  }

  return <section className="card">
    {error && <p role="alert" className="notice error">{error}</p>}
    {mensaje && <p role="status" className="notice ok">{mensaje}</p>}
    {borrador && puedeGestionar ? <form id={formularioId} onSubmit={(evento) => {
      evento.preventDefault();
      void ejecutar(async () => {
        const guardado = await apiRequest<ParametrosInstitucionales>(rutaConfiguracion + '/parametros',
          opciones('PUT', { ...datos, motivo }));
        alActualizar(guardado);
        setBorrador(null);
        setMotivo('');
        setMensaje('Parámetros guardados.');
      });
    }}>
      <fieldset disabled={ocupado} className="admin-parametros-grid">
        {Object.entries(campos).map(([llave, titulo]) => {
          const campo = llave as keyof typeof campos;
          return <label key={campo} className={campo === 'organismo' || campo === 'zona_horaria' ? 'admin-campo-amplio' : ''}>
            {titulo}<input required value={datos[campo]}
              onChange={(evento) => setBorrador({ ...datos, [campo]: evento.target.value })} />
          </label>;
        })}
        <label className="admin-ejercicio">Ejercicio vigente<input type="number" min={1900} max={9999} required value={datos.ejercicio || ''}
          onChange={(evento) => setBorrador({ ...datos, ejercicio: Number(evento.target.value) })} /></label>
        <label className="admin-campo-amplio">Motivo<input required value={motivo}
          onChange={(evento) => setMotivo(evento.target.value)} /></label>
      </fieldset>
    </form> :
      <dl className="admin-parametros-grid">
        {Object.entries(campos).map(([campo, titulo]) => <div key={campo}
          className={campo === 'organismo' || campo === 'zona_horaria' ? 'admin-campo-amplio' : ''}>
          <dt>{titulo}</dt><dd>{parametros[campo as keyof typeof campos]}</dd>
        </div>)}
        <div><dt>Ejercicio vigente</dt><dd>{parametros.ejercicio}</dd></div>
      </dl>
    }
    {puedeGestionar && <HistorialConfiguracion acciones={borrador ? <>
      <button type="button" className="secondary" disabled={ocupado} onClick={cancelar}>Cancelar</button>
      <button type="submit" form={formularioId} className="primary" disabled={ocupado}>Guardar parámetros</button>
    </> : <button type="button" className="primary"
      onClick={() => { setMensaje(''); setBorrador(parametros); }}>Editar parámetros</button>} />}
  </section>;
}

export function ConfiguracionUC({ moneda, puedeGestionar, alPendiente }: {
  moneda: string; puedeGestionar: boolean; alPendiente: (pendiente: boolean) => void;
}) {
  const [lista, setLista] = useState<UC[]>([]);
  const [hoy, setHoy] = useState('');
  const [consulta, setConsulta] = useState<{ fecha: string; valor?: UC }>();
  const [editando, setEditando] = useState(false);
  const [plan, setPlan] = useState<PlanUC | null>(null);
  const [nueva, setNueva] = useState(ucVacia);
  const [fecha, setFecha] = useState('');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const pendiente = nueva !== ucVacia;
  useEffect(() => alPendiente(pendiente || ocupado), [alPendiente, ocupado, pendiente]);

  async function consultar() {
    const [valores, fechaInstitucional] = await Promise.all([
      apiRequest<UC[]>(rutaConfiguracion + '/uc'),
      apiRequest<string>(rutaConfiguracion + '/uc/fecha-institucional'),
    ]);
    setLista([...valores].sort((a, b) => b.fecha_inicio_vigencia.localeCompare(a.fecha_inicio_vigencia)));
    setHoy(fechaInstitucional);
  }
  useEffect(() => {
    void consultar().catch((causa: unknown) => setError(causa instanceof Error ? causa.message : 'No se pudo consultar la UC.'));
  }, []);

  async function ejecutar(operacion: () => Promise<void>) {
    setOcupado(true); setError(''); setMensaje('');
    try { await operacion(); }
    catch (causa) { setError(causa instanceof Error ? causa.message : 'No se pudo completar la operación.'); }
    finally { setOcupado(false); }
  }

  return <section className="card admin-uc">
    {error && <p role="alert" className="notice error">{error}</p>}
    {mensaje && <p role="status" className="notice ok">{mensaje}</p>}
    <h4>Valor vigente de la UC</h4>
    {hoy && (() => {
      const vigente = lista.find((uc) => uc.estado === 'VIGENTE' && uc.fecha_inicio_vigencia <= hoy &&
        (!uc.fecha_fin_vigencia || hoy <= uc.fecha_fin_vigencia));
      return vigente ? <>
        <p className="admin-uc-importe"><strong>{valorVisible(vigente.valor_uc, vigente.moneda)}</strong></p>
        <dl className="admin-parametros-grid">
          <div><dt>Normativa</dt><dd>{vigente.resolucion}</dd></div>
          <div><dt>Organismo emisor</dt><dd>{vigente.organismo_emisor}</dd></div>
          <div><dt>Vigente desde</dt><dd>{fechaVisible(vigente.fecha_inicio_vigencia)}</dd></div>
          <div><dt>Vigente hasta</dt><dd>{fechaVisible(vigente.fecha_fin_vigencia)}</dd></div>
        </dl>
      </> :
        <p>Sin valor aplicable al {fechaVisible(hoy)}.</p>;
    })()}
    {puedeGestionar && !editando && <button type="button" className="primary" onClick={() => setEditando(true)}>+ Nuevo valor de la UC</button>}
    <form className="admin-acciones admin-uc-consulta" onSubmit={(evento) => { evento.preventDefault(); void ejecutar(async () => {
      const valores = await apiRequest<UC[]>(rutaConfiguracion + '/uc?fecha=' + fecha);
      setConsulta({ fecha, valor: valores[0] });
    }); }}>
      <label>Consultar valor de la UC a la fecha:<input type="date" required value={fecha} onChange={(evento) => setFecha(evento.target.value)} /></label>
      <button className="secondary" disabled={ocupado}>Consultar</button>
    </form>
    {consulta && <p role="status">{fechaVisible(consulta.fecha)} · {consulta.valor ?
      valorVisible(consulta.valor.valor_uc, consulta.valor.moneda) + ' · ' + consulta.valor.resolucion : 'Sin valor aplicable'}</p>}
    <h4>Historial de valores y vigencias</h4>
    <table className="admin-uc-vigencias">
      <thead><tr><th>Normativa</th><th>Organismo</th><th>Valor UC</th><th>Desde</th><th>Hasta</th><th>Estado</th></tr></thead>
      <tbody>{lista.map((uc) => <tr key={uc.id_configuracion}>
        <td>{uc.resolucion}</td><td>{uc.organismo_emisor}</td><td>{valorVisible(uc.valor_uc, uc.moneda)}</td>
        <td>{fechaVisible(uc.fecha_inicio_vigencia)}</td><td>{fechaVisible(uc.fecha_fin_vigencia)}</td>
        <td>{hoy && (uc.estado !== 'VIGENTE' ? 'Histórica' : uc.fecha_inicio_vigencia > hoy ? 'Futura' :
          uc.fecha_fin_vigencia && uc.fecha_fin_vigencia < hoy ? 'Histórica' : 'Vigente')}</td>
      </tr>)}</tbody>
    </table>
    {puedeGestionar && editando && !plan && <section>
      <h4>Nuevo valor de la UC</h4>
      <form onSubmit={(evento) => { evento.preventDefault(); void ejecutar(async () => {
        setPlan(await apiRequest<PlanUC>(rutaConfiguracion + '/uc/previsualizacion', opciones('POST', {
          ...nueva, valor_uc: nueva.valor_uc.trim().replace(',', '.'), moneda,
        })));
      }); }}>
        <div className="admin-parametros-grid">
        {Object.entries(camposUC).map(([llave, titulo]) => {
          const campo = llave as keyof typeof camposUC;
          return <label key={campo}>{titulo}<input required inputMode={campo === 'valor_uc' ? 'decimal' : undefined}
            type={campo.startsWith('fecha_') ? 'date' : 'text'} value={nueva[campo]}
            onChange={(evento) => setNueva({ ...nueva, [campo]: evento.target.value })} /></label>;
        })}
        </div>
        <button className="primary" disabled={ocupado}>Revisar nuevo valor</button>
        <button type="button" className="secondary" disabled={ocupado} onClick={() => {
          if (pendiente && !window.confirm('¿Descartar el nuevo valor sin registrar?')) return;
          setEditando(false); setNueva(ucVacia);
        }}>Cancelar</button>
      </form>
    </section>}
    {plan && <section aria-label="Confirmar nuevo valor de la UC">
      <h4>Confirmar nuevo valor de la UC</h4>
      {plan.anterior ? <p>Valor anterior {valorVisible(plan.anterior.valor_uc, plan.anterior.moneda)}
        {' · '}{fechaVisible(plan.anterior.fecha_inicio_vigencia)} a {fechaVisible(plan.fecha_fin_anterior)}</p> :
        <p>Primer valor registrado.</p>}
      <p>Nuevo valor {valorVisible(plan.nuevo.valor_uc, plan.nuevo.moneda)}
        {' · '}{fechaVisible(plan.nuevo.fecha_inicio_vigencia)} a Sin vencimiento</p>
      {plan.anterior && <p>Variación {((Number(plan.nuevo.valor_uc) / Number(plan.anterior.valor_uc) - 1) * 100)
        .toLocaleString('es-AR', { signDisplay: 'always', maximumFractionDigits: 2 })} %</p>}
      <p>Se conservarán los rangos y fundamentos existentes. Al confirmar se volverán a comprobar las vigencias y las liquidaciones afectadas.</p>
      <div className="admin-acciones">
        <button type="button" className="secondary" disabled={ocupado} onClick={() => setPlan(null)}>Cancelar confirmación</button>
        <button type="button" className="primary" disabled={ocupado} onClick={() => void ejecutar(async () => {
          await apiRequest(rutaConfiguracion + '/uc', opciones('POST', { plan }));
          setPlan(null); setEditando(false); setNueva(ucVacia);
          await consultar(); setMensaje('Nuevo valor de la UC registrado.');
        })}>Confirmar nuevo valor</button>
      </div>
    </section>}
    {puedeGestionar && <HistorialConfiguracion />}
  </section>;
}

function tituloActuacion(item: Actuacion) {
  if (item.accion === 'ALTA_UC') return 'Alta de nuevo valor de la UC';
  if (item.accion === 'VIGENCIA_UC') {
    return item.anterior?.fecha_fin_vigencia === null && item.nuevo.fecha_fin_vigencia
      ? 'Cierre de vigencia anterior' : 'Ajuste de fin de vigencia';
  }
  return item.accion;
}

function HistorialConfiguracion({ acciones }: { acciones?: ReactNode }) {
  const [historial, setHistorial] = useState<Actuacion[] | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function ejecutar(operacion: () => Promise<void>) {
    setOcupado(true);
    setError('');
    try { await operacion(); }
    catch (causa) { setError(causa instanceof Error ? causa.message : 'No se pudo consultar el historial.'); }
    finally { setOcupado(false); }
  }

  return <div className="admin-historial">
    {error && <p role="alert" className="notice error">{error}</p>}
    {historial?.length === 0 && <p>Sin cambios registrados.</p>}
    <div className="admin-acciones">
      {acciones}
      <button type="button" className="secondary" disabled={ocupado} onClick={() => void ejecutar(async () => {
        setHistorial(await apiRequest<Actuacion[]>(rutaConfiguracion + '/configuracion/historial'));
      })}>Consultar historial de configuración</button>
    </div>
    {historial && <ul>{historial.map((item, indice) => <li key={indice}><details>
      <summary>{tituloActuacion(item)} · {formatearFechaHoraArgentina(item.registrada_en, true, { segundos: true })} · {item.motivo}</summary>
      <p>Usuario {item.usuario_nombre?.trim() || item.usuario_id}
        {item.usuario_nombre?.trim() && <> · ID <code>{item.usuario_id}</code></>}</p>
      <pre>{JSON.stringify({ anterior: item.anterior, nuevo: item.nuevo }, (clave, valor: unknown) => clave === 'rangos' ? undefined : valor, 2)}</pre>
    </details></li>)}</ul>}
  </div>;
}
