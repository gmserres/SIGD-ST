import { Download, FileSignature, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { descargarArchivoDisposicion } from '../../api/documentos';
import { consultarHabilitacionProveedorOP } from '../../api/controlProveedorOP';
import type { HabilitacionProveedorOP } from '../../api/controlProveedorOP';
import {
  consultarVistaPreviaWord,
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
import { formatearCUIT } from '../../utils/cuit';
import { formatearMonedaARS } from '../../utils/moneda.mjs';
import { estadoDisposicion } from '../../utils/disposicionesVista';
import { Button, Field, Notice } from '../ui';
import { DatosDisposicion, ModalDisposicion } from './ModalDisposicion';
import { TextoDisposicion } from './TextoDisposicion';
import { etiquetaFondoInterviniente } from '../../utils/fondos';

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
  abierto: boolean;
  onCerrar: () => void;
  onAbrirOP?: () => void;
  onBorrador: (borrador: DisposicionBorrador | null) => void;
  onActoActualizado: (emitida: DisposicionEmitida) => void;
  datosOP: { numero?: string | null; proveedor?: string | null; cuit?: string | null; importe?: string | number | null; establecimiento?: string | null; fondo?: string | null };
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
  abierto, onCerrar, onAbrirOP, onBorrador, onActoActualizado, datosOP,
}: Props) {
  const consulta = useRef(0);
  const operacionEnCurso = useRef(false);
  const borradorGuardado = useRef<DisposicionBorrador | null>(null);
  const [habilitacion, setHabilitacion] = useState<HabilitacionProveedorOP | null>(null);
  const [borrador, setBorrador] = useState<DisposicionBorrador | null>(null);
  const [emitidaLocal, setEmitida] = useState<DisposicionEmitida | null>(null);
  const emitida = emitidaLocal?.estado_formalizacion === 'FORMALIZADA'
    ? emitidaLocal : disposicionActual ?? emitidaLocal;
  const formalizada = Boolean(emitida && estadoDisposicion(emitida) === 'FORMALIZADA');
  const [numero, setNumero] = useState('');
  const [editandoTexto, setEditandoTexto] = useState(false);
  const [vistaWord, setVistaWord] = useState<{ borrador: DisposicionBorrador; numero: string; texto?: string; error?: string }>();
  const [revisionVista, setRevisionVista] = useState(0);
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
    formalizada, responsable,
  });
  const borradorEditable = !soloLectura && responsable && estadoOP === 'VIGENTE' && !cuitIncompatible
    && habilitacion?.estado === 'HABILITADO' && !errorConsulta;
  const cambiosPendientes = borrador !== null && !mismoTextoBorrador(borrador, borradorGuardado.current);
  const vistaActual = vistaWord?.borrador === borrador && vistaWord?.numero === numero ? vistaWord : undefined;
  const consultarVista = abierto && !emitida && !cargando && !cambiosPendientes && !borrador?.obsoleto;
  const puedeEmitirTexto = borradorEditable && acciones.emitir && !cambiosPendientes
    && borradorGuardado.current !== null && !borradorGuardado.current.obsoleto && Boolean(vistaActual?.texto);

  useEffect(() => {
    if (!consultarVista || !borrador) return;
    const peticion = new AbortController();
    const espera = window.setTimeout(() => {
      void consultarVistaPreviaWord(expedienteId, documentoOpId, numero, peticion.signal).then(
        (vista) => {
          if (peticion.signal.aborted) return;
          setVistaWord(mismoTextoBorrador(borrador, vista)
            ? { borrador, numero, texto: vista.texto }
            : { borrador, numero, error: 'El borrador guardado cambió. Reconsultá el texto antes de emitir.' });
        },
        (motivo) => {
          if (!peticion.signal.aborted) setVistaWord({ borrador, numero, error: errorMensaje(motivo) });
        },
      );
    }, 250);
    return () => { window.clearTimeout(espera); peticion.abort(); };
  }, [borrador, consultarVista, documentoOpId, expedienteId, numero, revisionVista]);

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
    onBorrador(guardado);
    setCargando(false);
  }

  const cargar = useCallback(async (compartir = false) => {
    const actual = ++consulta.current;
    setCargando(true);
    setErrorConsulta('');
    try {
      const [estado, consultaBorrador] = await Promise.allSettled([
        soloLectura ? Promise.resolve(null) : consultarHabilitacionProveedorOP(expedienteId, documentoOpId, compartir ? revisionProveedor : undefined),
        obtenerBorradorDisposicionOP(expedienteId, documentoOpId, compartir ? revisionProveedor : undefined),
      ]);
      if (actual !== consulta.current) return;
      setHabilitacion(estado.status === 'fulfilled' ? estado.value : null);
      if (!operacionEnCurso.current && consultaBorrador.status === 'fulfilled') {
        const borradorExistente = consultaBorrador.value;
        const anterior = borradorGuardado.current;
        borradorGuardado.current = borradorExistente;
        setBorrador((visible) => conciliarBorrador(visible, anterior, borradorExistente));
      }
      const errores = [estado, consultaBorrador].flatMap((resultado) =>
        resultado.status === 'rejected' ? [errorMensaje(resultado.reason)] : []);
      if (errores.length) setErrorConsulta(errores.join(' '));
    } catch (errorDesconocido) {
      if (actual === consulta.current) {
        setHabilitacion(null);
        setErrorConsulta(errorMensaje(errorDesconocido));
      }
    } finally {
      if (actual === consulta.current) setCargando(false);
    }
  }, [documentoOpId, expedienteId, revisionProveedor, soloLectura]);

  useEffect(() => {
    if (!abierto || emitida) return;
    void cargar(true);
    return () => { ++consulta.current; };
  }, [abierto, cargar, emitida]);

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
      onActoActualizado(confirmada);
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
      const actualizada = await formalizarDisposicion(
        emitida.id_disposicion,
        fechaFormalizacion,
      );
      setEmitida(actualizada);
      onActoActualizado(actualizada);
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

  const campos = ['visto', 'considerando', 'dispone'] as const;
  const bruto = emitida ? emitida.importe : datosOP.importe;
  const bloquesVigencia = !soloLectura && !emitida && responsable && consultaValidacion !== 'VIGENTE';
  const mostrarBloqueoOP = !soloLectura && !emitida && !cargando && (!borradorEditable && responsable);
  const estadoVisible = emitida ? formalizada ? 'Formalizada' : 'Emitida' : borrador ? 'Borrador'
    : cargando ? 'Consultando…' : errorConsulta ? 'Consulta no disponible' : 'OP sin disposición';
  const cuit = emitida ? emitida.cuit : borrador?.proveedor_definitivo_cuit || datosOP.cuit;
  const numeroOP = emitida ? emitida.numero_op : datosOP.numero;
  return <ModalDisposicion titulo={emitida ? `Disposición ${emitida.numero_disposicion}` : 'Disposición por Orden de Pago'}
    open={abierto} procesando={procesando} onCerrar={onCerrar}
    acciones={<>
      {onAbrirOP && <Button disabled={procesando} data-detalle-relacionado onClick={onAbrirOP}>Ver Orden de Pago</Button>}
      {emitida?.ruta_docx?.trim() && <Button onClick={() => void descargar()}><Download aria-hidden="true" />Descargar Word</Button>}
    </>}
    avisos={<>
      {bloquesVigencia && <Notice tone="warning" title={consultaValidacion === 'CONSULTANDO'
        ? 'Emisión bloqueada mientras se consulta la validación administrativa.'
        : consultaValidacion === 'PENDIENTE'
          ? 'Emisión bloqueada. Validá o revalidá el expediente desde Validación.'
          : 'Emisión bloqueada. No se pudo verificar la validación administrativa.'}>
        {consultaValidacion === 'ERROR' && <Button onClick={onConsultarValidacion}>Volver a consultar</Button>}
      </Notice>}
      {mostrarBloqueoOP && <Notice tone="warning" title={cuitIncompatible ? 'El CUIT de la OP no coincide con el proveedor contratado.'
        : habilitacion?.mensaje || 'No se pudo confirmar la habilitación de esta OP.'}>
        {habilitacion?.proxima_accion}
      </Notice>}
      {confirmacion && <Notice tone="success" title={confirmacion} />}
      {error && <Notice tone="danger" title={error} />}
      {errorConsulta && <Notice tone="danger" title={errorConsulta}><Button onClick={() => void cargar()}>Reintentar consulta</Button></Notice>}
    </>}
    general={<DatosDisposicion datos={[
      ['Número de disposición', emitida ? emitida.numero_disposicion : borrador?.numero_disposicion],
      ['OP vinculada', numeroOP ? normalizarNumeroOP(numeroOP) : null],
      ['Archivo de la OP', nombreArchivo],
      ['Proveedor', emitida ? emitida.proveedor : borrador?.proveedor_definitivo_razon_social || datosOP.proveedor],
      ['CUIT', cuit ? formatearCUIT(cuit) : null],
      ['Establecimiento', emitida ? emitida.establecimiento : datosOP.establecimiento],
      ['Fondo', (emitida ? emitida.fondo_interviniente : datosOP.fondo)
        ? etiquetaFondoInterviniente(emitida ? emitida.fondo_interviniente : datosOP.fondo) : null],
      ['Importe bruto', bruto == null ? null : formatearMonedaARS(bruto)],
      ['Estado', estadoVisible],
      ['Fecha de emisión', emitida?.fecha_emision ? formatearFechaHoraArgentina(emitida.fecha_emision) : null],
      ...(emitida ? [['Objeto', emitida.objeto], ['Procedimiento', emitida.procedimiento_contratacion], ['Norma', emitida.norma_uc]] as [string, string][] : []),
    ]} />}
    texto={emitida ? (emitida.texto_emitido ? <TextoDisposicion texto={emitida.texto_emitido} /> : <p>Texto no registrado.</p>)
      : borrador ? <>
        <div className="d-editor-tools">
          {(cambiosPendientes || borradorGuardado.current?.obsoleto) && <Notice tone="warning" title={cambiosPendientes
            ? borradorGuardado.current ? 'Hay cambios pendientes. Guardá el borrador antes de emitir.'
              : 'El borrador ya no está disponible en el servidor. Regeneralo antes de volver a editar.'
            : 'El contexto del borrador cambió. Regeneralo antes de emitir.'} />}
          {borradorEditable && <div className="ds-actions">
            <Button disabled={procesando} aria-pressed={editandoTexto} onClick={() => setEditandoTexto((editar) => !editar)}>
              {editandoTexto ? 'Vista previa' : 'Editar texto'}
            </Button>
            <Button disabled={procesando || cargando} onClick={() => void generar(true)}><RefreshCw aria-hidden="true" />Regenerar</Button>
            <Button disabled={procesando || cargando || !borradorGuardado.current || !cambiosPendientes || borradorGuardado.current.obsoleto}
              onClick={() => void guardar()}><Save aria-hidden="true" />Guardar borrador</Button>
            <Button variant="primary" disabled={procesando || !numero.trim() || !puedeEmitirTexto}
              onClick={() => void emitir()}><FileSignature aria-hidden="true" />Emitir Disposición</Button>
          </div>}
        </div>
        <div className="d-editor">
          {borradorEditable && <Field label="Número de disposición">{(props) => <input {...props}
            disabled={procesando} value={numero} onChange={(event) => setNumero(event.target.value)} placeholder="Ejemplo: 148/2026" />}</Field>}
          {!editandoTexto && !cambiosPendientes && vistaActual?.error && <Notice tone="danger" title={vistaActual.error}>
            <Button onClick={() => { setVistaWord(undefined); setRevisionVista((revision) => revision + 1); void cargar(); }}>Reintentar vista previa</Button>
          </Notice>}
          {!editandoTexto && consultarVista && !vistaActual && <p role="status">Preparando vista previa del Word…</p>}
          {!editandoTexto && !cambiosPendientes && vistaActual?.texto ? <TextoDisposicion texto={vistaActual.texto} />
            : campos.map((campo) => borradorEditable && editandoTexto ? <Field key={campo} label={campo.toUpperCase()}>{(props) => <textarea {...props} rows={5}
            disabled={procesando} value={borrador[campo]} onChange={(event) => setBorrador({ ...borrador, [campo]: event.target.value })} />}</Field>
            : <section key={campo}><h4>{campo.toUpperCase()}</h4><TextoDisposicion texto={borrador[campo]} /></section>)}
        </div>
      </> : cargando ? <p role="status">Consultando borrador…</p>
        : borradorEditable ? <Button variant="primary" disabled={procesando} onClick={() => void generar()}>
          <FileSignature aria-hidden="true" />{procesando ? 'Generando…' : 'Generar borrador de Disposición'}
        </Button> : <p>{errorConsulta ? 'Borrador no disponible para consulta.' : 'Sin borrador registrado.'}</p>}
    formalizacion={!emitida ? <p>La formalización corresponde a una disposición emitida.</p> : <>
      <DatosDisposicion datos={[
        ['Estado', formalizada ? 'Formalizada' : 'Pendiente de formalización'],
        ['Fecha de formalización', emitida.fecha_formalizacion ? formatearFechaArgentina(emitida.fecha_formalizacion) : null],
        ['Fecha y hora de registro', emitida.registrado_formalizacion_en ? formatearFechaHoraArgentina(emitida.registrado_formalizacion_en) : null],
        ['Responsable', emitida.usuario_registro_formalizacion],
      ]} />
      {acciones.formalizar && (!confirmandoFormalizacion ? (
        <Button variant="primary" onClick={() => { setFechaFormalizacion(fechaLocalISO()); setConfirmandoFormalizacion(true); }}>
          <FileSignature aria-hidden="true" />Registrar formalización
        </Button>
      ) : (
        <div className="d-editor">
          <p>Confirme que la Disposición N.º {emitida.numero_disposicion} fue incorporada al expediente papel y firmada. SIGD-ST registrará esta constancia administrativa; no realiza ni valida la firma.</p>
          <Field label="Fecha de formalización">{(props) => <input {...props} type="date" disabled={procesando}
            min={emitida.fecha_emision.slice(0, 10)} max={fechaLocalISO()} value={fechaFormalizacion} onChange={(event) => setFechaFormalizacion(event.target.value)} />}</Field>
          <div className="ds-actions">
            <Button variant="neutral" disabled={procesando} onClick={() => setConfirmandoFormalizacion(false)}>Cancelar</Button>
            <Button variant="primary" disabled={procesando || !fechaFormalizacion} onClick={() => void formalizar()}>
              {procesando ? 'Registrando…' : 'Confirmar formalización'}
            </Button>
          </div>
        </div>
      ))}
    </>} />;
}
