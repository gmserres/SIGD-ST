import { CheckCircle2, Download, FileSignature, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { descargarArchivoDisposicion } from '../../api/documentos';
import { consultarHabilitacionProveedorOP } from '../../api/controlProveedorOP';
import type { HabilitacionProveedorOP } from '../../api/controlProveedorOP';
import {
  emitirDisposicionOP,
  formalizarDisposicion,
  generarBorradorDisposicionOP,
  guardarBorradorDisposicionOP,
  obtenerBorradorDisposicionOP,
} from '../../api/disposiciones';
import type {
  DisposicionBorrador,
  DisposicionEmitida,
} from '../../api/disposiciones';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from '../../utils/fechas';
import { normalizarNumeroOP } from '../../utils/identidadOP';
import { accionesOP, type EstadoConsultaValidacion } from '../../api/validacionAdministrativa.mjs';
import { conciliarBorrador, mismoTextoBorrador } from '../../api/borradorDisposicion.mjs';

type Props = {
  expedienteId: string;
  documentoOpId: string;
  nombreArchivo: string;
  revisionProveedor: number;
  disposicionActual?: DisposicionEmitida | null;
  soloLectura?: boolean;
  estadoOP: string | null | undefined;
  cuitIncompatible: boolean;
  responsable: boolean;
  consultaValidacion: EstadoConsultaValidacion;
  onConsultarValidacion: () => void;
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
  disposicionActual,
  soloLectura = false,
  estadoOP,
  cuitIncompatible,
  responsable,
  consultaValidacion,
  onConsultarValidacion,
  integradaEnOP = false,
}: Props) {
  const consulta = useRef(0);
  const operacionEnCurso = useRef(false);
  const borradorGuardado = useRef<DisposicionBorrador | null>(null);
  const [habilitacion, setHabilitacion] = useState<HabilitacionProveedorOP | null>(null);
  const [borrador, setBorrador] = useState<DisposicionBorrador | null>(null);
  const [emitidaLocal, setEmitida] = useState<DisposicionEmitida | null>(null);
  const emitida = emitidaLocal?.estado_formalizacion === 'FORMALIZADA'
    ? emitidaLocal : disposicionActual ?? emitidaLocal;
  const [numero, setNumero] = useState('');
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [errorConsulta, setErrorConsulta] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [confirmandoFormalizacion, setConfirmandoFormalizacion] = useState(false);
  const [fechaFormalizacion, setFechaFormalizacion] = useState(fechaLocalISO());
  const acciones = accionesOP({
    terminal: soloLectura, estadoOP,
    cuitIncompatible: cuitIncompatible || habilitacion?.estado === 'REQUIERE_REGULARIZACION_OP',
    habilitada: !cargando && habilitacion?.estado === 'HABILITADO',
    validacion: consultaValidacion, emitida: Boolean(emitida),
    formalizada: emitida?.estado_formalizacion === 'FORMALIZADA', responsable,
  });
  const borradorEditable = !soloLectura && estadoOP === 'VIGENTE' && !cuitIncompatible
    && habilitacion?.estado === 'HABILITADO';
  const cambiosPendientes = borrador !== null && !mismoTextoBorrador(borrador, borradorGuardado.current);
  const puedeEmitirTexto = acciones.emitir && !cambiosPendientes
    && borradorGuardado.current !== null && !borradorGuardado.current.obsoleto;

  function empezarOperacion() {
    if (operacionEnCurso.current) return false;
    operacionEnCurso.current = true;
    setProcesando(true);
    setError('');
    setConfirmacion('');
    return true;
  }

  function terminarOperacion() {
    operacionEnCurso.current = false;
    setProcesando(false);
  }

  function aplicarBorradorGuardado(guardado: DisposicionBorrador | null) {
    ++consulta.current;
    borradorGuardado.current = guardado;
    setBorrador(guardado);
    setCargando(false);
  }

  const cargar = useCallback(async (compartir = false) => {
    const actual = ++consulta.current;
    setCargando(true);
    setErrorConsulta('');
    try {
      const [estado, borradorExistente] = await Promise.all([
        consultarHabilitacionProveedorOP(expedienteId, documentoOpId, compartir ? revisionProveedor : undefined),
        obtenerBorradorDisposicionOP(expedienteId, documentoOpId),
      ]);
      if (actual !== consulta.current) return;
      setHabilitacion(estado);
      if (!operacionEnCurso.current) {
        const anterior = borradorGuardado.current;
        borradorGuardado.current = borradorExistente;
        setBorrador((visible) => conciliarBorrador(visible, anterior, borradorExistente));
      }
    } catch (errorDesconocido) {
      if (actual === consulta.current) {
        setHabilitacion(null);
        setErrorConsulta(errorMensaje(errorDesconocido));
      }
    } finally {
      if (actual === consulta.current) setCargando(false);
    }
  }, [documentoOpId, expedienteId, revisionProveedor]);

  useEffect(() => {
    void cargar(true);
    return () => { ++consulta.current; };
  }, [cargar]);

  async function generar(regenerar = false) {
    if (!borradorEditable || cargando || operacionEnCurso.current) return;
    if (regenerar && cambiosPendientes && !window.confirm('Comenzar de nuevo descartará los cambios pendientes. ¿Regenerar el borrador?')) return;
    if (!empezarOperacion()) return;
    try {
      aplicarBorradorGuardado(await generarBorradorDisposicionOP(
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
      terminarOperacion();
    }
  }

  async function guardar() {
    if (!borrador || !borradorEditable || cargando || !borradorGuardado.current || !empezarOperacion()) return;
    try {
      aplicarBorradorGuardado(await guardarBorradorDisposicionOP(
        expedienteId, documentoOpId, borrador,
      ));
      setConfirmacion('Cambios del borrador actualizados. La Disposición aún no fue emitida.');
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
    } finally {
      terminarOperacion();
    }
  }

  async function emitir() {
    if (!puedeEmitirTexto || !borrador || operacionEnCurso.current) return;
    const normalizado = numero.trim();
    if (!normalizado) {
      setError('Ingresá el número institucional de la Disposición.');
      return;
    }
    if (!empezarOperacion()) return;
    let reconsultar = false;
    try {
      const confirmada = await emitirDisposicionOP(expedienteId, documentoOpId, normalizado, borrador);
      if (!confirmada?.id_disposicion || !confirmada.numero_disposicion
          || confirmada.expediente_id !== expedienteId || confirmada.documento_op_id !== documentoOpId) {
        throw new Error('El backend no devolvió una confirmación de emisión para esta OP.');
      }
      setEmitida(confirmada);
      aplicarBorradorGuardado(null);
      setConfirmacion(`Disposición ${confirmada.numero_disposicion} emitida correctamente.`);
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
      reconsultar = true;
    } finally {
      terminarOperacion();
      if (reconsultar) void cargar();
    }
  }

  async function formalizar() {
    if (!acciones.formalizar || !emitida || !fechaFormalizacion || !empezarOperacion()) return;
    try {
      setEmitida(await formalizarDisposicion(
        emitida.id_disposicion,
        fechaFormalizacion,
      ));
      setConfirmacion('Formalización registrada. El estado, los indicadores y el historial se están actualizando.');
      setConfirmandoFormalizacion(false);
    } catch (errorDesconocido) {
      setError(errorMensaje(errorDesconocido));
    } finally {
      terminarOperacion();
    }
  }

  const descargar = async () => {
    if (!emitida) return;
    try {
      await descargarArchivoDisposicion(emitida.id_disposicion, emitida.numero_disposicion);
    } catch (err) {
      setError(errorMensaje(err));
    }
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
      {cargando && !emitida && !borrador ? <p className="empty">Consultando Disposición...</p> : emitida ? (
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
                {!acciones.formalizar ? null : !confirmandoFormalizacion ? (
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
      ) : !borradorEditable ? (
        <div className="control-proveedor-op-message"><p>{habilitacion?.mensaje || 'La OP no está habilitada.'}</p><small>{habilitacion?.proxima_accion}</small></div>
      ) : !borrador ? (
        <button className="secondary" type="button" disabled={procesando} onClick={() => void generar()}>
          <FileSignature />{procesando ? 'Generando...' : 'Generar borrador de Disposición'}
        </button>
      ) : (
        <>
          <label>Número de Disposición<input disabled={procesando} value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ejemplo: 148/2026" /></label>
          <label>VISTO<textarea disabled={procesando} value={borrador.visto} onChange={(e) => setBorrador({ ...borrador, visto: e.target.value })} /></label>
          <label>CONSIDERANDO<textarea disabled={procesando} value={borrador.considerando} onChange={(e) => setBorrador({ ...borrador, considerando: e.target.value })} /></label>
          <label>DISPONE<textarea disabled={procesando} value={borrador.dispone} onChange={(e) => setBorrador({ ...borrador, dispone: e.target.value })} /></label>
          {cambiosPendientes && <p role="status">{borradorGuardado.current
            ? 'Hay cambios pendientes. Guardá el borrador antes de emitir.'
            : 'El borrador ya no está disponible en el servidor. Regeneralo antes de volver a editar.'}</p>}
          {borradorGuardado.current?.obsoleto && <p role="status">El contexto del borrador cambió. Regeneralo antes de emitir.</p>}
          <div className="disposicion-op-actions">
            <button className="secondary" type="button" disabled={procesando || cargando} onClick={() => void generar(true)}><RefreshCw />Regenerar</button>
            <button className="secondary" type="button" disabled={procesando || cargando || !borradorGuardado.current || !cambiosPendientes || borradorGuardado.current.obsoleto} onClick={() => void guardar()}><Save />Guardar borrador</button>
            {responsable && <button className="primary" type="button" disabled={procesando || !numero.trim() || !puedeEmitirTexto} onClick={() => void emitir()}><FileSignature />Emitir Disposición</button>}
          </div>
        </>
      )}
      {!soloLectura && !emitida && responsable && consultaValidacion !== 'VIGENTE' && (
        <div className="notice warning" role="status">
          {consultaValidacion === 'CONSULTANDO'
            ? 'Emisión bloqueada mientras se consulta la validación administrativa.'
            : consultaValidacion === 'PENDIENTE'
              ? 'Emisión bloqueada. Validá o revalidá el expediente desde Validación administrativa.'
              : 'Emisión bloqueada. No se pudo verificar la validación administrativa.'}
          {consultaValidacion === 'ERROR' && <button className="small-button" type="button" onClick={onConsultarValidacion}>Volver a consultar</button>}
        </div>
      )}
      {confirmacion && <div className="notice success" role="status" aria-live="polite">{confirmacion}</div>}
      {error && <div className="notice error" role="alert">{error}</div>}
      {errorConsulta && <div className="notice error" role="alert">{errorConsulta}</div>}
    </section>
  );
}
