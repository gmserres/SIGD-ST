import { useState } from 'react';
import { CircleCheck, ScanSearch, TriangleAlert } from 'lucide-react';
import { apiRequest } from '../../api/apiError';
import { asociarOPHistorica, regularizarIdentificacionOP } from '../../api/contrataciones';
import type { Contratacion } from '../../api/contrataciones';
import { formatearFechaHoraArgentina } from '../../utils/fechas';
import { normalizarNumeroOP } from '../../utils/identidadOP';
import { formatearCentavosARS, formatearMonedaARS, importeACentavos } from '../../utils/moneda.mjs';

type DocumentoOP = {
  id: string;
  contratacion_id?: string | null;
  importe_bruto_op?: string | number | null;
  cuit_op?: string | null;
  numero_op?: string | null;
  estado_op?: 'VIGENTE' | 'PENDIENTE_IDENTIFICACION' | 'INVALIDADA' | null;
  asociada_en?: string | null;
  asociada_por?: string | null;
};

type Analisis = {
  op_detectada: boolean;
  proveedor: string | null;
  cuit: string | null;
  orden_pago: string | null;
  importe_bruto: string | number | null;
  advertencias: string[];
};

type Props = {
  expedienteId: string;
  documento: DocumentoOP;
  contrataciones: Contratacion[];
  soloLectura: boolean;
  puedeGestionarContratos: boolean;
  usuarioAsociacion?: string | null;
  onActualizado: () => void;
};

const dinero = (value: string | number | null | undefined) => formatearMonedaARS(value ?? 0);
const cuitComparable = (value: string | null | undefined) => (value || '').replace(/\D/g, '');

export function ControlEconomicoOPCard({ expedienteId, documento, contrataciones, soloLectura, puedeGestionarContratos, usuarioAsociacion, onActualizado }: Props) {
  const [analisis, setAnalisis] = useState<Analisis | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [contratacionSeleccionada, setContratacionSeleccionada] = useState('');
  const [numeroOPVerificado, setNumeroOPVerificado] = useState('');
  const [motivoIdentificacion, setMotivoIdentificacion] = useState('');
  const [confirmoOriginal, setConfirmoOriginal] = useState(false);

  const contrato = contrataciones.find((item) => item.id === documento.contratacion_id) || null;
  const bruto = documento.importe_bruto_op ?? analisis?.importe_bruto ?? null;
  const cuitOp = documento.cuit_op || analisis?.cuit || null;
  const acumuladoBackend = importeACentavos(contrato?.importe_op_validas) ?? 0n;
  const saldoBackend = importeACentavos(contrato?.saldo_pendiente) ?? 0n;
  const importeDocumentoCentavos = importeACentavos(documento.importe_bruto_op);
  const brutoCentavos = importeACentavos(bruto);
  const importeActualEnAcumulado = documento.estado_op === 'VIGENTE' && Boolean(documento.numero_op) && documento.importe_bruto_op != null;
  const acumuladoAnterior = acumuladoBackend - (importeActualEnAcumulado ? importeDocumentoCentavos ?? 0n : 0n);
  const saldoResultante = documento.estado_op === 'INVALIDADA'
    ? saldoBackend
    : documento.importe_bruto_op != null
      ? saldoBackend
      : brutoCentavos === null ? saldoBackend : saldoBackend - brutoCentavos;
  const cuitCoincide = !contrato || !cuitOp || cuitComparable(contrato.proveedor_cuit) === cuitComparable(cuitOp);
  const contratosActivos = contrataciones.filter((item) => item.estado === 'VIGENTE');

  async function asociarHistorica() {
    if (!contratacionSeleccionada) { setError('Seleccioná explícitamente la contratación correspondiente.'); return; }
    setCargando(true); setError('');
    try {
      setAnalisis(await asociarOPHistorica(expedienteId, documento.id, contratacionSeleccionada));
      onActualizado();
    } catch (err) { setError(err instanceof Error ? err.message : 'No fue posible regularizar la asociación contractual.'); }
    finally { setCargando(false); }
  }

  async function analizar() {
    setCargando(true); setError('');
    try {
      const preview = await apiRequest<Analisis>(`/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documento.id)}/analisis-op`);
      setAnalisis(preview);
      const resultado = await apiRequest<Analisis>(`/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documento.id)}/analisis-op`, { method: 'POST' });
      setAnalisis(resultado);
      onActualizado();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible analizar la Orden de Pago.');
    } finally { setCargando(false); }
  }

  async function regularizarNumeroOP() {
    setCargando(true); setError('');
    try {
      await regularizarIdentificacionOP(expedienteId, documento.id, {
        numero_op: numeroOPVerificado,
        motivo: motivoIdentificacion,
        verificado_documento_original: true,
      });
      setNumeroOPVerificado(''); setMotivoIdentificacion(''); setConfirmoOriginal(false);
      onActualizado();
    } catch (err) { setError(err instanceof Error ? err.message : 'No fue posible regularizar el número de OP.'); }
    finally { setCargando(false); }
  }

  return <section className="contract-op-card" aria-label="Control económico de la Orden de Pago">
    <div className="contract-op-heading"><strong>Vinculación contractual de la OP</strong>{documento.estado_op === 'INVALIDADA' ? <span className="badge red">Invalidada</span> : documento.estado_op === 'PENDIENTE_IDENTIFICACION' ? <span className="badge yellow">Identificación pendiente</span> : cuitCoincide ? <span className="badge green">OP vigente</span> : <span className="badge red">CUIT distinto</span>}</div>
    {documento.estado_op === 'PENDIENTE_IDENTIFICACION' && <>
      <div className="notice warning">No se identificó un número confiable. Esta OP no integra el acumulado y no puede generar Disposición hasta regularizarla.</div>
      {!soloLectura && puedeGestionarContratos && <div className="contract-op-association-form">
        <label>Número leído en el documento original
          <input value={numeroOPVerificado} onChange={(event) => setNumeroOPVerificado(event.target.value)} maxLength={255} />
        </label>
        <label>Motivo de regularización
          <input value={motivoIdentificacion} onChange={(event) => setMotivoIdentificacion(event.target.value)} maxLength={4000} />
        </label>
        <label className="checkbox-label"><input type="checkbox" checked={confirmoOriginal} onChange={(event) => setConfirmoOriginal(event.target.checked)} />Confirmo que transcribí el número directamente del documento original.</label>
        <button className="small-button" type="button" disabled={cargando || !numeroOPVerificado.trim() || !motivoIdentificacion.trim() || !confirmoOriginal} onClick={() => void regularizarNumeroOP()}>{cargando ? 'Registrando…' : 'Guardar identificación verificada'}</button>
      </div>}
    </>}
    {!contrato ? <>
      <div className="notice warning">{documento.contratacion_id ? 'La contratación asociada no está vigente o no pudo recuperarse.' : 'OP histórica sin contratación asociada; no se deduce un importe contratado desde este documento.'}</div>
      {!documento.contratacion_id && contratosActivos.length > 0 && puedeGestionarContratos && !soloLectura && documento.estado_op !== 'INVALIDADA' && <div className="contract-op-association-form">
        <label>Regularizar asociación de esta OP
          <select value={contratacionSeleccionada} onChange={(event) => setContratacionSeleccionada(event.target.value)}>
            <option value="">Seleccionar contratación</option>
            {contratosActivos.map((item) => <option key={item.id} value={item.id}>{item.proveedor_razon_social} · CUIT {item.proveedor_cuit} · {item.objeto} · {dinero(item.importe_vigente)}</option>)}
          </select>
        </label>
        <p className="muted">La asociación analiza nuevamente el documento y el backend verifica CUIT, bruto, duplicidad y saldo. El importe contratado se registra por separado.</p>
        <button className="small-button" type="button" disabled={cargando || !contratacionSeleccionada} onClick={() => void asociarHistorica()}>{cargando ? 'Validando…' : 'Analizar y asociar OP'}</button>
      </div>}
    </> : <>
      <div className="contract-op-details">
        <div><span>Proveedor contratado</span><strong>{contrato.proveedor_razon_social}</strong></div>
        <div><span>CUIT contratado</span><strong>{contrato.proveedor_cuit}</strong></div>
        <div><span>CUIT extraído de la OP</span><strong>{cuitOp || 'Pendiente de análisis'}</strong></div>
        <div><span>Importe bruto de la OP</span><strong>{bruto == null ? 'Pendiente de análisis' : dinero(bruto)}</strong></div>
        <div><span>Importe vigente contratado</span><strong>{dinero(contrato.importe_vigente)}</strong></div>
        <div><span>Acumulado anterior</span><strong>{formatearCentavosARS(acumuladoAnterior)}</strong></div>
        <div><span>Saldo resultante</span><strong>{formatearCentavosARS(saldoResultante)}</strong></div>
      </div>
      {cuitOp && !cuitCoincide && <div className="notice error" role="alert"><TriangleAlert />El CUIT de la OP difiere del proveedor contratado. El backend impide continuar.</div>}
      {analisis?.advertencias.map((warning) => <div key={warning} className="notice warning"><TriangleAlert />{warning}</div>)}
      {analisis?.proveedor && cuitCoincide && analisis.proveedor.trim().toLocaleLowerCase('es') !== contrato.proveedor_razon_social.trim().toLocaleLowerCase('es') && <div className="notice warning">La razón social de la OP difiere; el CUIT coincide.</div>}
      {documento.numero_op && <p className="muted">OP {normalizarNumeroOP(documento.numero_op)}</p>}
      {documento.asociada_en && <small className="muted">Asociada el {formatearFechaHoraArgentina(documento.asociada_en, true)} por {usuarioAsociacion || documento.asociada_por || 'usuario no informado'}.</small>}
      {contrato.estado === 'VIGENTE' && documento.estado_op !== 'INVALIDADA' && !soloLectura && <button className="small-button" type="button" disabled={cargando} onClick={() => void analizar()}><ScanSearch size={15} />{cargando ? 'Analizando…' : documento.importe_bruto_op == null ? 'Analizar y validar CUIT e importe' : 'Reanalizar OP'}</button>}
      {documento.importe_bruto_op != null && cuitCoincide && <p className="contract-op-valid"><CircleCheck size={15} />Bruto y CUIT guardados y validados en el backend.</p>}
    </>}
    {error && <div className="notice error" role="alert">{error}</div>}
  </section>;
}
