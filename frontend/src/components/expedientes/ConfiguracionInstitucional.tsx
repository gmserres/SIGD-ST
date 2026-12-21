import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatearFechaHoraArgentina } from '../../utils/fechas';
import { apiRequest } from '../../api/apiError';
import { rutaConfiguracion } from '../../api/configuracionInstitucional';
import type { ParametrosInstitucionales } from '../../api/configuracionInstitucional';

type Rango = {
  limite_inferior: string; limite_superior: string; limite_inferior_inclusivo: boolean;
  limite_superior_inclusivo: boolean; procedimiento: string; articulo: string; inciso: string; referencia_normativa: string;
};
type UC = { id_configuracion: string; valor_uc: string; moneda: string; resolucion: string; organismo_emisor: string;
  fecha_inicio_vigencia: string; fecha_fin_vigencia: string | null; rangos: Rango[] };
type Actuacion = { accion: string; registrada_en: string; usuario_id: string; motivo: string; anterior: object | null; nuevo: object };


const campos = {
  organismo: 'Denominación', codigo_distrito: 'Código de distrito', distrito: 'Distrito', localidad: 'Localidad de emisión',
  provincia: 'Provincia', dependencia: 'Dependencia', moneda: 'Moneda', zona_horaria: 'Zona horaria',
} as const;
const camposUC = { valor_uc: 'Valor UC', resolucion: 'Resolución', organismo_emisor: 'Organismo emisor',
  fecha_inicio_vigencia: 'Desde', fecha_fin_vigencia: 'Hasta' } as const;
const camposRango = { limite_inferior: 'Límite inferior', limite_superior: 'Límite superior',
  procedimiento: 'Procedimiento', articulo: 'Artículo', inciso: 'Inciso', referencia_normativa: 'Fundamento' } as const;
const rangoVacio: Rango = { limite_inferior: '', limite_superior: '', limite_inferior_inclusivo: true,
  limite_superior_inclusivo: true, procedimiento: '', articulo: '', inciso: '', referencia_normativa: '' };
const ucVacia = { valor_uc: '', resolucion: '', organismo_emisor: '', fecha_inicio_vigencia: '', fecha_fin_vigencia: '' };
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
  const [motivoUC, setMotivoUC] = useState('');
  const [lista, setLista] = useState<UC[]>([]);
  const [nueva, setNueva] = useState(ucVacia);
  const [rangos, setRangos] = useState([rangoVacio]);
  const [fecha, setFecha] = useState('');
  const [cierre, setCierre] = useState({ id: '', fecha_fin_vigencia: '', motivo: '' });
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const pendiente = nueva !== ucVacia || rangos.length !== 1 || rangos[0] !== rangoVacio ||
    Boolean(motivoUC || cierre.motivo || (cierre.id &&
      cierre.fecha_fin_vigencia !== (lista.find((uc) => uc.id_configuracion === cierre.id)?.fecha_fin_vigencia ?? '')));
  useEffect(() => alPendiente(pendiente || ocupado), [alPendiente, ocupado, pendiente]);

  async function consultar(dia = '') {
    setLista(await apiRequest<UC[]>(rutaConfiguracion + '/uc' + (dia ? '?fecha=' + dia : '')));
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
    <h4>Unidad de Contratación</h4>
    <form onSubmit={(evento) => { evento.preventDefault(); void ejecutar(() => consultar(fecha)); }}>
      <label>Configuración aplicable a fecha<input type="date" value={fecha} onChange={(evento) => setFecha(evento.target.value)} /></label>
      <button disabled={ocupado}>Consultar</button>
      <button type="button" disabled={ocupado} onClick={() => { setFecha(''); void ejecutar(() => consultar()); }}>Ver todas las vigencias</button>
    </form>
    {!lista.length && <p>Sin configuración UC para la consulta.</p>}
    {lista.map((uc) => <details key={uc.id_configuracion}>
      <summary>{uc.resolucion} · {uc.valor_uc} {uc.moneda} · {uc.fecha_inicio_vigencia} a {uc.fecha_fin_vigencia ?? 'sin fin'}</summary>
      <p>{uc.organismo_emisor}</p>
      <ul>{uc.rangos.map((rango, indice) => <li key={indice}>
        {rango.procedimiento} · {rango.limite_inferior_inclusivo ? '[' : '('}{rango.limite_inferior}, {rango.limite_superior}{rango.limite_superior_inclusivo ? ']' : ')'} UC · Art. {rango.articulo} inc. {rango.inciso} · {rango.referencia_normativa}
      </li>)}</ul>
      {puedeGestionar && <button type="button" onClick={() => setCierre({ id: uc.id_configuracion, fecha_fin_vigencia: uc.fecha_fin_vigencia ?? '', motivo: '' })}>Editar fin de vigencia</button>}
    </details>)}
    {puedeGestionar && cierre.id && <form onSubmit={(evento) => { evento.preventDefault(); void ejecutar(async () => {
      await apiRequest(rutaConfiguracion + '/uc/' + cierre.id + '/vigencia', opciones('PATCH', { fecha_fin_vigencia: cierre.fecha_fin_vigencia, motivo: cierre.motivo }));
      setCierre({ id: '', fecha_fin_vigencia: '', motivo: '' }); await consultar(fecha); setMensaje('Vigencia actualizada.');
    }); }}>
      <label>Fin de vigencia<input type="date" required value={cierre.fecha_fin_vigencia} onChange={(evento) => setCierre({ ...cierre, fecha_fin_vigencia: evento.target.value })} /></label>
      <label>Motivo de vigencia<input required value={cierre.motivo} onChange={(evento) => setCierre({ ...cierre, motivo: evento.target.value })} /></label>
      <button disabled={ocupado}>Guardar vigencia</button>
    </form>}
    {puedeGestionar && <details>
      <summary>Registrar configuración UC</summary>
      <form onSubmit={(evento) => { evento.preventDefault(); void ejecutar(async () => {
        await apiRequest(rutaConfiguracion + '/uc', opciones('POST', {
          ...nueva, fecha_fin_vigencia: nueva.fecha_fin_vigencia || null, moneda, rangos, motivo: motivoUC,
        }));
        setNueva(ucVacia); setMotivoUC(''); setRangos([rangoVacio]); await consultar(fecha); setMensaje('Configuración UC registrada.');
      }); }}>
        {Object.entries(camposUC).map(([llave, titulo]) => {
          const campo = llave as keyof typeof camposUC;
          return <label key={campo}>{titulo}<input required={campo !== 'fecha_fin_vigencia'}
            type={campo.startsWith('fecha_') ? 'date' : 'text'} value={nueva[campo]}
            onChange={(evento) => setNueva({ ...nueva, [campo]: evento.target.value })} /></label>;
        })}
        {rangos.map((rango, indice) => <fieldset key={indice}><legend>Rango {indice + 1}</legend>
          {Object.entries(camposRango).map(([llave, titulo]) => {
            const campo = llave as keyof typeof camposRango;
            return <label key={campo}>{titulo}<input required value={rango[campo]}
              onChange={(evento) => setRangos(rangos.map((item, i) => i === indice ? { ...item, [campo]: evento.target.value } : item))} /></label>;
          })}
          {(['limite_inferior_inclusivo', 'limite_superior_inclusivo'] as const).map((campo) =>
            <label key={campo}><input type="checkbox" checked={rango[campo]}
              onChange={(evento) => setRangos(rangos.map((item, i) => i === indice ? { ...item, [campo]: evento.target.checked } : item))} />
              {campo === 'limite_inferior_inclusivo' ? 'Incluye el límite inferior' : 'Incluye el límite superior'}</label>)}
          {rangos.length > 1 && <button type="button" onClick={() => setRangos(rangos.filter((_, i) => i !== indice))}>Quitar rango</button>}
        </fieldset>)}
        <button type="button" onClick={() => setRangos([...rangos, rangoVacio])}>Agregar rango</button>
        <label>Motivo del alta UC<input required value={motivoUC} onChange={(evento) => setMotivoUC(evento.target.value)} /></label>
        <button className="primary" disabled={ocupado}>Registrar UC</button>
      </form>
    </details>}
    {puedeGestionar && <HistorialConfiguracion />}
  </section>;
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
      <summary>{item.accion} · {formatearFechaHoraArgentina(item.registrada_en, true, { segundos: true })} · {item.motivo}</summary>
      <p>Usuario {item.usuario_id}</p><pre>{JSON.stringify({ anterior: item.anterior, nuevo: item.nuevo }, null, 2)}</pre>
    </details></li>)}</ul>}
  </div>;
}
