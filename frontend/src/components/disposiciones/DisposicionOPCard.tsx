import { CheckCircle2, Download, FileSignature, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '../../api/config';
import { consultarHabilitacionProveedorOP } from '../../api/controlProveedorOP';
import type { HabilitacionProveedorOP } from '../../api/controlProveedorOP';
import {
  emitirDisposicionOP,
  formalizarDisposicion,
  generarBorradorDisposicionOP,
  guardarBorradorDisposicionOP,
  obtenerBorradorDisposicionOP,
  obtenerDisposicionOP,
} from '../../api/disposiciones';
import type {
  DisposicionBorrador,
  DisposicionEmitida,
} from '../../api/disposiciones';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from '../../utils/fechas';
import { normalizarNumeroOP } from '../../utils/identidadOP';

type Props = {
  expedienteId: string;
  documentoOpId: string;
  nombreArchivo: string;
  revisionProveedor: number;
  soloLectura?: boolean;
  integradaEnOP?: boolean;
};

const errorMensaje = (error: unknown) => (
  error instanceof Error ? error.message : 'No fue posible completar la operación.'
);

const fechaLocalISO = () => {
  const hoy = new Date();
  const offset = hoy.getTimezoneOffset() * 60_000;
  return new Date(hoy.getTime() - offset).toISOString().slice(0, 10);
};

export function DisposicionOPCard({
  expedienteId,
  documentoOpId,
  nombreArchivo,
  revisionProveedor,
  soloLectura = false,
  integradaEnOP = false,
}: Props) {
  const consulta = useRef(0);
  const formalizacionEnCurso = useRef(false);
  const [habilitacion, setHabilitacion] = useState<HabilitacionProveedorOP | null>(null);
  const [borrador, setBorrador] = useState<DisposicionBorrador | null>(null);
  const [emitida, setEmitida] = useState<DisposicionEmitida | null>(null);
  const [numero, setNumero] = useState('');
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [confirmandoFormalizacion, setConfirmandoFormalizacion] = useState(false);
  const [fechaFormalizacion, setFechaFormalizacion] = useState(fechaLocalISO());

  const cargar = useCallback(async () => {
    const actual = ++consulta.current;
    setCargando(true);
    setError('');
    try {
      const [disposicion, estado, borradorExistente] = await Promise.all([
        obtenerDisposicionOP(expedienteId, documentoOpId),
        consultarHabilitacionProveedorOP(expedienteId, documentoOpId),
        obtenerBorradorDisposicionOP(expedienteId, documentoOpId),
      ]);
      if (actual !== consulta.current) return;
      setEmitida(disposicion);
      setHabilitacion(estado);
      setBorrador(borradorExistente);
      if (disposicion) setNumero(disposicion.numero_disposicion);
    } catch (errorDesconocido) {
      if (actual === consulta.current) setError(errorMensaje(errorDesconocido));
    } finally {
      if (actual === consulta.current) setCargando(false);
    }
  }, [documentoOpId, expedienteId, revisionProveedor]);

  useEffect(() => { void cargar(); }, [cargar]);

  async function generar(regenerar = false) {
    setProcesando(true);
    setError('');
    setConfirmacion('');
    try {
      setBorrador(await generarBorradorDisposicionOP(
        expedienteId, documentoOpId, regenerar,
      ));
      setConfirmacion(
        regenerar
          ? 'Borrador regenerado. Revisá el texto antes de emitir la Disposición.'
          : 'Borrador generado. Revisá el texto antes de emitir la Disposición.',
      );
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
    } finally {
      setProcesando(false);
    }
  }

  async function guardar() {
    if (!borrador) return;
    setProcesando(true);
    setError('');
    setConfirmacion('');
    try {
      setBorrador(await guardarBorradorDisposicionOP(
        expedienteId, documentoOpId, borrador,
      ));
      setConfirmacion('Cambios del borrador actualizados. La Disposición aún no fue emitida.');
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
    } finally {
      setProcesando(false);
    }
  }

  async function emitir() {
    const normalizado = numero.trim();
    if (!normalizado) {
      setError('Ingresá el número institucional de la Disposición.');
      return;
    }
    setProcesando(true);
    setError('');
    try {
      setEmitida(await emitirDisposicionOP(
        expedienteId, documentoOpId, normalizado,
      ));
      setBorrador(null);
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
      await cargar();
    } finally {
      setProcesando(false);
    }
  }

  async function formalizar() {
    if (formalizacionEnCurso.current || procesando || !emitida || !fechaFormalizacion) return;
    formalizacionEnCurso.current = true;
    setProcesando(true);
    setError('');
    setConfirmacion('');
    try {
      setEmitida(await formalizarDisposicion(
        emitida.id_disposicion,
        fechaFormalizacion,
      ));
      setConfirmacion('Formalización registrada. El estado, los indicadores y el historial se están actualizando.');
      setConfirmandoFormalizacion(false);
    } catch (errorDesconocido) {
      await cargar();
      setError(errorMensaje(errorDesconocido));
    } finally {
      formalizacionEnCurso.current = false;
      setProcesando(false);
    }
  }

  const descargar = () => {
    if (!emitida) return;
    window.open(`${API_URL}/storage/${emitida.ruta_docx.replace(/^\/+/, '')}`, '_blank');
  };

  return (
    <section className="disposicion-op-card">
      <div className="disposicion-op-heading">
        <div>
          <span className="eyebrow">Disposición de esta OP</span>
          <strong>{integradaEnOP ? 'Disposición y formalización' : nombreArchivo}</strong>
        </div>
        {emitida && <span className="badge green">
          {emitida.estado_formalizacion === 'FORMALIZADA' ? 'Formalizada' : 'Emitida'}
        </span>}
      </div>
      {cargando ? <p className="empty">Consultando Disposición...</p> : emitida ? (
        <>
          <div className="disposicion-op-summary">
            <div><span>Número</span><strong>{emitida.numero_disposicion}</strong></div>
            <div><span>Fecha</span><strong>{formatearFechaHoraArgentina(emitida.fecha_emision)}</strong></div>
            <div><span>OP</span><strong>{normalizarNumeroOP(emitida.numero_op)}</strong></div>
            <div><span>Proveedor</span><strong>{emitida.proveedor}</strong></div>
            <div><span>CUIT</span><strong>{emitida.cuit}</strong></div>
          </div>
          <div className="disposicion-op-formalizacion">
            {emitida.estado_formalizacion === 'FORMALIZADA' ? (
              <div className="notice success">
                <strong><CheckCircle2 />Disposición formalizada</strong>
                <span>Fecha: {formatearFechaArgentina(emitida.fecha_formalizacion)}</span>
                <span>Registrado por: {emitida.usuario_registro_formalizacion}</span>
                <span>Registrado en SIGD-ST: {formatearFechaHoraArgentina(emitida.registrado_formalizacion_en || null)}</span>
              </div>
            ) : (
              <>
                <p className="muted"><strong>Disposición emitida</strong> · Pendiente de formalización</p>
                {soloLectura ? null : !confirmandoFormalizacion ? (
                  <button className="primary" type="button" onClick={() => {
                    setFechaFormalizacion(fechaLocalISO());
                    setConfirmandoFormalizacion(true);
                  }}><FileSignature />Registrar formalización</button>
                ) : (
                  <div className="disposicion-op-confirmacion">
                    <p>Confirme que la Disposición N.º {emitida.numero_disposicion} fue incorporada al expediente papel y firmada. SIGD-ST registrará esta constancia administrativa; no realiza ni valida la firma.</p>
                    <label>Fecha de formalización<input type="date" disabled={procesando} min={emitida.fecha_emision.slice(0, 10)} max={fechaLocalISO()} value={fechaFormalizacion} onChange={(e) => setFechaFormalizacion(e.target.value)} /></label>
                    <div className="disposicion-op-actions">
                      <button className="secondary" type="button" disabled={procesando} onClick={() => setConfirmandoFormalizacion(false)}>Cancelar</button>
                      <button className="primary" type="button" disabled={procesando || !fechaFormalizacion} onClick={() => void formalizar()}>{procesando ? 'Registrando...' : 'Confirmar formalización'}</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
          <button className="secondary" type="button" onClick={descargar}><Download />Descargar DOCX definitivo</button>
        </>
      ) : soloLectura ? (
        <p className="muted">El Expediente está finalizado. No admite nuevas actuaciones.</p>
      ) : habilitacion?.estado !== 'HABILITADO' ? (
        <div className="control-proveedor-op-message"><p>{habilitacion?.mensaje || 'La OP no está habilitada.'}</p><small>{habilitacion?.proxima_accion}</small></div>
      ) : !borrador ? (
        <button className="secondary" type="button" disabled={procesando} onClick={() => void generar()}>
          <FileSignature />{procesando ? 'Generando...' : 'Generar borrador de Disposición'}
        </button>
      ) : (
        <>
          <label>Número de Disposición<input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ejemplo: 148/2026" /></label>
          <label>VISTO<textarea value={borrador.visto} onChange={(e) => setBorrador({ ...borrador, visto: e.target.value })} /></label>
          <label>CONSIDERANDO<textarea value={borrador.considerando} onChange={(e) => setBorrador({ ...borrador, considerando: e.target.value })} /></label>
          <label>DISPONE<textarea value={borrador.dispone} onChange={(e) => setBorrador({ ...borrador, dispone: e.target.value })} /></label>
          <div className="disposicion-op-actions">
            <button className="secondary" type="button" disabled={procesando} onClick={() => void generar(true)}><RefreshCw />Regenerar</button>
            <button className="secondary" type="button" disabled={procesando} onClick={() => void guardar()}><Save />Guardar</button>
            <button className="primary" type="button" disabled={procesando || !numero.trim()} onClick={() => void emitir()}><FileSignature />{procesando ? 'Emitiendo...' : 'Emitir Disposición'}</button>
          </div>
        </>
      )}
      {confirmacion && <div className="notice success" role="status" aria-live="polite">{confirmacion}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
    </section>
  );
}
