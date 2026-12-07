import { Fragment, useCallback, useEffect, useState } from 'react';
import { History, Pencil, Plus, Ban } from 'lucide-react';
import { obtenerSesion } from '../../api/auth';
import type { UsuarioSesion } from '../../api/auth';
import {
  anularContratacion,
  crearContratacion,
  listarContrataciones,
  modificarContratacion,
  obtenerEconomiaExpediente,
  obtenerHistorialContractual,
} from '../../api/contrataciones';
import type { Contratacion, ContratacionInput, EconomiaExpediente, ModificacionContractual } from '../../api/contrataciones';
import { ContratacionesAltaTable } from './ContratacionesAltaTable';
import { formatearFechaHoraArgentina } from '../../utils/fechas';
import { formatearCentavosARS, formatearMonedaARS, importeACentavos } from '../../utils/moneda.mjs';

type Props = {
  expedienteId: string;
  estadoExpediente: string;
  onEconomiaChange?: (economia: EconomiaExpediente, contrataciones: Contratacion[]) => void;
};

const dinero = (value: string | number | null | undefined) => formatearMonedaARS(value ?? 0);
const puedeEditarEstado = (estado: string) => !['CERRADO', 'ARCHIVADO', 'DESISTIDO'].includes(estado);
const terminales = new Set(['CERRADO', 'ARCHIVADO', 'DESISTIDO']);
const fechaHoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export function ControlEconomicoContractual({ expedienteId, estadoExpediente, onEconomiaChange }: Props) {
  const [contratos, setContratos] = useState<Contratacion[]>([]);
  const [economia, setEconomia] = useState<EconomiaExpediente | null>(null);
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [draft, setDraft] = useState<ContratacionInput[]>([]);
  const [agregando, setAgregando] = useState(false);
  const [edicionId, setEdicionId] = useState<string | null>(null);
  const [importeNuevo, setImporteNuevo] = useState('');
  const [motivo, setMotivo] = useState('');
  const [anulacionId, setAnulacionId] = useState<string | null>(null);
  const [confirmarAnulacion, setConfirmarAnulacion] = useState(false);
  const [historialId, setHistorialId] = useState<string | null>(null);
  const [historiales, setHistoriales] = useState<Record<string, ModificacionContractual[]>>({});
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');

  const editable = puedeEditarEstado(estadoExpediente);
  const responsable = usuario?.rol === 'ADMINISTRADOR' || usuario?.rol === 'SECRETARIO_TECNICO';

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const [rows, resumen] = await Promise.all([
        listarContrataciones(expedienteId), obtenerEconomiaExpediente(expedienteId),
      ]);
      setContratos(rows);
      setEconomia(resumen);
      onEconomiaChange?.(resumen, rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible recuperar el control económico.');
    } finally {
      setCargando(false);
    }
  }, [expedienteId, onEconomiaChange]);

  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => { void obtenerSesion().then(setUsuario); }, []);

  async function guardarNueva() {
    if (draft.length !== 1 || !draft[0].proveedor_id || !draft[0].objeto.trim() || !draft[0].importe_contratado || !draft[0].fecha) {
      setError('Completá proveedor, objeto, importe y fecha de la contratación.'); return;
    }
    setProcesando(true); setError('');
    try {
      await crearContratacion(expedienteId, draft[0]);
      setDraft([]); setAgregando(false); await cargar();
    } catch (err) { setError(err instanceof Error ? err.message : 'No fue posible agregar la contratación.'); }
    finally { setProcesando(false); }
  }

  async function guardarModificacion(id: string) {
    if (!motivo.trim() || !importeNuevo) { setError('Ingresá un nuevo importe y el motivo de la modificación.'); return; }
    setProcesando(true); setError('');
    try {
      await modificarContratacion(id, importeNuevo, motivo.trim());
      setEdicionId(null); setMotivo(''); setImporteNuevo(''); await cargar();
    } catch (err) { setError(err instanceof Error ? err.message : 'No fue posible modificar el importe.'); }
    finally { setProcesando(false); }
  }

  async function confirmarAnulacionAhora(id: string) {
    if (!motivo.trim() || !confirmarAnulacion) { setError('Ingresá el motivo y confirmá expresamente la anulación.'); return; }
    setProcesando(true); setError('');
    try {
      await anularContratacion(id, motivo.trim());
      setAnulacionId(null); setConfirmarAnulacion(false); setMotivo(''); await cargar();
    } catch (err) { setError(err instanceof Error ? err.message : 'No fue posible anular la contratación.'); }
    finally { setProcesando(false); }
  }

  async function verHistorial(id: string) {
    if (historialId === id) { setHistorialId(null); return; }
    setHistorialId(id); setError('');
    try {
      const items = await obtenerHistorialContractual(id);
      setHistoriales((prev) => ({ ...prev, [id]: items }));
    }
    catch (err) { setError(err instanceof Error ? err.message : 'No fue posible consultar el historial contractual.'); }
  }

  const porcentaje = Number(economia?.importe_contratado)
    ? Number(economia?.importe_op_validas) * 100 / Number(economia?.importe_contratado)
    : 0;
  const saldoNuevoCentavos = edicionId
    ? (() => {
      const contrato = contratos.find((item) => item.id === edicionId);
      const nuevo = importeACentavos(importeNuevo || '0');
      const acumulado = importeACentavos(contrato?.importe_op_validas);
      return nuevo === null || acumulado === null ? null : nuevo - acumulado;
    })()
    : null;

  return <section className="card economic-contractual-card" aria-labelledby="control-economico-heading">
    <div className="card-title"><div><span className="eyebrow">Fondo Compensador</span><h3 id="control-economico-heading">Control económico y contractual</h3></div>
      {economia?.tiene_contrataciones_registradas && <span className="badge blue">Control contractual activo</span>}
    </div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {cargando ? <p className="empty">Cargando resumen económico…</p> : economia && <>
      {!economia.tiene_contrataciones_registradas && <div className="notice warning"><strong>Regularización contractual pendiente.</strong> No hay contratos registrados; los importes de las OP no se toman como importe contratado. {editable && responsable ? 'Podés registrar las contrataciones que correspondan.' : 'El expediente histórico permanece consultable.'}</div>}
      <div className="economic-summary-grid">
        <div><span>Total contratado vigente</span><strong>{dinero(economia.importe_contratado)}</strong></div>
        <div><span>Bruto OP válidas incorporadas</span><strong>{dinero(economia.importe_op_validas)}</strong></div>
        <div><span>Bruto OP formalizadas</span><strong>{dinero(economia.importe_op_formalizadas)}</strong></div>
        <div><span>Saldo pendiente</span><strong>{dinero(economia.saldo_pendiente)}</strong></div>
        <div><span>Ejecución económica</span><strong>{porcentaje.toLocaleString('es-AR', { maximumFractionDigits: 1 })}%</strong></div>
      </div>
      <div className="progress-track" aria-label={`Ejecución económica ${porcentaje.toFixed(1)} por ciento`}><div style={{ width: `${Math.min(100, Math.max(0, porcentaje))}%` }} /></div>
      <div className="contract-table-wrap">
        <table className="contract-table economic-contract-table">
          <thead><tr><th>Proveedor</th><th>CUIT</th><th>Objeto</th><th>Original</th><th>Vigente</th><th>OP acumuladas</th><th>Formalizado</th><th>Saldo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {contratos.length === 0 ? <tr><td colSpan={10} className="empty-cell">Sin contrataciones registradas.</td></tr> : contratos.map((contrato) => <Fragment key={contrato.id}>
              <tr className={contrato.estado === 'ANULADA' ? 'contract-row-cancelled' : ''}>
                <td>{contrato.proveedor_razon_social}</td><td>{contrato.proveedor_cuit}</td><td>{contrato.objeto}</td>
                <td>{dinero(contrato.importe_original)}</td><td>{dinero(contrato.importe_vigente)}</td>
                <td>{dinero(contrato.importe_op_validas)}</td><td>{dinero(contrato.importe_op_formalizadas)}</td><td>{dinero(contrato.saldo_pendiente)}</td>
                <td><span className={`badge ${contrato.estado === 'VIGENTE' ? 'green' : 'gray'}`}>{contrato.estado === 'VIGENTE' ? 'Vigente' : 'Anulada'}</span></td>
                <td><div className="contract-row-actions">
                  <button className="small-button" type="button" onClick={() => void verHistorial(contrato.id)} title="Consultar historial"><History size={15} />Historial</button>
                  {responsable && editable && contrato.estado === 'VIGENTE' && <>
                    <button className="small-button" type="button" onClick={() => { setEdicionId(contrato.id); setImporteNuevo(String(contrato.importe_vigente)); setMotivo(''); setError(''); }} title="Modificar importe"><Pencil size={15} />Modificar</button>
                    <button className="small-button danger-text" type="button" onClick={() => { setAnulacionId(contrato.id); setMotivo(''); setConfirmarAnulacion(false); setError(''); }} title="Anular contratación"><Ban size={15} />Anular</button>
                  </>}
                </div></td>
              </tr>
              {edicionId === contrato.id && <tr key={`${contrato.id}-edit`}><td colSpan={10}><div className="contract-inline-editor">
                <div className="contract-edit-metrics"><span>Importe original: <strong>{dinero(contrato.importe_original)}</strong></span><span>Importe vigente: <strong>{dinero(contrato.importe_vigente)}</strong></span><span>OP válidas acumuladas: <strong>{dinero(contrato.importe_op_validas)}</strong></span><span>Nuevo saldo: <strong>{saldoNuevoCentavos === null ? '—' : formatearCentavosARS(saldoNuevoCentavos)}</strong></span></div>
                <label>Nuevo importe contratado<input type="number" min={Number(contrato.importe_op_validas)} step="0.01" value={importeNuevo} onChange={(event) => setImporteNuevo(event.target.value)} /></label>
                <label>Motivo obligatorio<textarea value={motivo} onChange={(event) => setMotivo(event.target.value)} maxLength={4000} /></label>
                <div className="actions"><button className="secondary" type="button" onClick={() => setEdicionId(null)}>Cancelar</button><button className="primary" type="button" disabled={procesando} onClick={() => void guardarModificacion(contrato.id)}>{procesando ? 'Guardando…' : 'Guardar modificación'}</button></div>
              </div></td></tr>}
              {anulacionId === contrato.id && <tr key={`${contrato.id}-cancel`}><td colSpan={10}><div className="contract-inline-editor"><strong>Anular contratación</strong><p>Solo puede anularse si no tiene OP válidas asociadas. La operación se conserva en el historial.</p><label>Motivo obligatorio<textarea value={motivo} onChange={(event) => setMotivo(event.target.value)} maxLength={4000} /></label><label className="checkbox-row"><input type="checkbox" checked={confirmarAnulacion} onChange={(event) => setConfirmarAnulacion(event.target.checked)} /><span>Confirmo la anulación de esta contratación.</span></label><div className="actions"><button className="secondary" type="button" onClick={() => setAnulacionId(null)}>Cancelar</button><button className="primary" type="button" disabled={procesando || !confirmarAnulacion} onClick={() => void confirmarAnulacionAhora(contrato.id)}>{procesando ? 'Anulando…' : 'Confirmar anulación'}</button></div></div></td></tr>}
              {historialId === contrato.id && <tr key={`${contrato.id}-history`}><td colSpan={10}><div className="contract-history"><strong>Historial de modificaciones</strong>{(historiales[contrato.id] || []).length === 0 ? <p className="muted">No hay modificaciones contractuales registradas.</p> : <ol>{historiales[contrato.id].map((evento) => <li key={evento.id}><time>{formatearFechaHoraArgentina(evento.fecha_hora, true)}</time><span>{dinero(evento.importe_anterior)} → {dinero(evento.importe_nuevo)}</span><span>{evento.motivo}</span><small>Usuario {evento.usuario || evento.usuario_id}</small></li>)}</ol>}</div></td></tr>}
            </Fragment>) }
          </tbody>
        </table>
      </div>
      {responsable && editable && <div className="contract-add-area">
        {!agregando ? <button className="secondary" type="button" onClick={() => { setDraft([{ proveedor_id: '', objeto: '', importe_contratado: '', fecha: fechaHoy() }]); setAgregando(true); }}><Plus size={16} />Agregar contratación</button> : <>
          <ContratacionesAltaTable value={draft} compact onChange={setDraft} disabled={procesando} />
          <div className="actions"><button className="secondary" type="button" onClick={() => setAgregando(false)}>Cancelar</button><button className="primary" type="button" disabled={procesando} onClick={() => void guardarNueva()}>{procesando ? 'Guardando…' : 'Guardar contratación'}</button></div>
        </>}
      </div>}
      {terminales.has(estadoExpediente) && <p className="muted">Expediente {estadoExpediente.toLocaleLowerCase('es')}: consulta de solo lectura.</p>}
    </>}
  </section>;
}
