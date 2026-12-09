import { Download, FileSignature, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { descargarArchivoDisposicion } from '../../api/documentos';
import { ApiError } from '../../api/apiError';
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
import { cambioVersionBorrador, hayCambiosBorrador, mismoTextoBorrador } from '../../api/borradorDisposicion.mjs';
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
  registrarGuardia: (guardia: ((continuar: () => void) => void) | null) => void;
  onAbrirOP?: () => void;
  onBorrador: (borrador: DisposicionBorrador | null) => void;
  onActoActualizado: (emitida: DisposicionEmitida) => void;
  datosOP: { numero?: string | null; proveedor?: string | null; cuit?: string | null; importe?: string | number | null; establecimiento?: string | null; fondo?: string | null };
};

function errorMensaje(error: unknown) {
  if (error instanceof TypeError) return 'No se pudo comunicar con el servidor. Volvé a intentar.';
  if (error instanceof ApiError && error.status >= 500) return 'El servidor no pudo completar la operación. Volvé a intentar.';
  return error instanceof Error ? error.message : 'No fue posible completar la operación.';
}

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
  abierto, onCerrar, onAbrirOP, onBorrador, onActoActualizado, datosOP, registrarGuardia,
}: Props) {
  const consulta = useRef(0);
  const operacionEnCurso = useRef(false);
  const borradorGuardado = useRef<DisposicionBorrador | null>(null);
  const visible = useRef<DisposicionBorrador | null>(null);
  const notificarBorrador = useRef(onBorrador);
  notificarBorrador.current = onBorrador;
  const [habilitacion, setHabilitacion] = useState<HabilitacionProveedorOP | null>(null);
  const [borrador, setBorrador] = useState<DisposicionBorrador | null>(null);
  const [emitidaLocal, setEmitida] = useState<DisposicionEmitida | null>(null);
  const emitida = emitidaLocal?.estado_formalizacion === 'FORMALIZADA'
    ? emitidaLocal : disposicionActual ?? emitidaLocal;
  const formalizada = Boolean(emitida && estadoDisposicion(emitida) === 'FORMALIZADA');
  const numero = borrador?.numero_disposicion ?? '';
  const [conflicto, setConflicto] = useState<{ remoto?: DisposicionBorrador | null }>();
  const [obsoletoRemoto, setObsoletoRemoto] = useState(false);
  const [salida, setSalida] = useState<{ continuar: () => void }>();
  const [editandoTexto, setEditandoTexto] = useState(false);
  const [vistaWord, setVistaWord] = useState<{ borrador: DisposicionBorrador; numero: string; texto?: string; error?: string }>();
  const [revisionVista, setRevisionVista] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [errorConsulta, setErrorConsulta] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  useEffect(() => {
    if (!abierto || soloLectura) setConfirmacion('');
  }, [abierto, soloLectura]);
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
    && habilitacion?.estado === 'HABILITADO' && !errorConsulta && borrador?.estado !== 'EMITIDO';
  const cambiosPendientes = hayCambiosBorrador(borrador, borradorGuardado.current);
  const obsoleto = Boolean(borrador?.obsoleto || obsoletoRemoto);
  const puedeGuardar = Boolean(borradorEditable && !cargando && borradorGuardado.current && cambiosPendientes && !obsoleto && !conflicto);
  const vistaActual = vistaWord?.borrador === borrador && vistaWord?.numero === numero ? vistaWord : undefined;
  const consultarVista = abierto && !emitida && !cargando && !cambiosPendientes && !obsoleto && !conflicto;
  const puedeEmitirTexto = borradorEditable && acciones.emitir && !cambiosPendientes
    && borradorGuardado.current !== null && !borradorGuardado.current.obsoleto && Boolean(vistaActual?.texto);

  useEffect(() => {
    if (!consultarVista || !borrador) return;
    const peticion = new AbortController();
    const espera = window.setTimeout(() => {
      void consultarVistaPreviaWord(expedienteId, documentoOpId, numero, peticion.signal).then(
        (vista) => {
          if (peticion.signal.aborted) return;
          setVistaWord(vista.version === borrador.version && mismoTextoBorrador(borrador, vista)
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
    visible.current = guardado;
    setBorrador(guardado);
    setConflicto(undefined);
    setObsoletoRemoto(false);
    onBorrador(guardado);
    setCargando(false);
  }

  const cargar = useCallback(async () => {
    const actual = ++consulta.current;
    setCargando(true);
    setErrorConsulta('');
    try {
      const [estado, consultaBorrador] = await Promise.allSettled([
        soloLectura ? Promise.resolve(null) : consultarHabilitacionProveedorOP(expedienteId, documentoOpId, revisionProveedor),
        obtenerBorradorDisposicionOP(expedienteId, documentoOpId),
      ]);
      if (actual !== consulta.current) return;
      setHabilitacion(estado.status === 'fulfilled' ? estado.value : null);
      if (!operacionEnCurso.current && consultaBorrador.status === 'fulfilled') {
        const borradorExistente = consultaBorrador.value;
        const anterior = borradorGuardado.current;
        setObsoletoRemoto(Boolean(borradorExistente?.obsoleto));
        if (hayCambiosBorrador(visible.current, anterior)) {
          setConflicto(cambioVersionBorrador(anterior, borradorExistente) ? { remoto: borradorExistente } : undefined);
        } else {
          borradorGuardado.current = borradorExistente;
          visible.current = borradorExistente;
          setBorrador(borradorExistente);
          setConflicto(undefined);
        }
        notificarBorrador.current(borradorExistente);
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
    void cargar();
    return () => { ++consulta.current; };
  }, [abierto, cargar, emitida]);

  async function generar(regenerar = false) {
    if (!borradorEditable || cargando || conflicto || operacionEnCurso.current || (!regenerar && borrador)) return;
    const confirmar = regenerar && Boolean(
      borrador?.modificado_manualmente || cambiosPendientes,
    );
    if (confirmar && !window.confirm('Regenerar sustituirá el texto anterior y descartará las ediciones manuales y los cambios pendientes. ¿Continuar?')) return;
    if (!empezarOperacion()) return;
    try {
      aplicarBorradorGuardado(await generarBorradorDisposicionOP(
        expedienteId, documentoOpId, regenerar, borradorGuardado.current?.version, confirmar,
      ));
      setConfirmacion(
        regenerar
          ? 'Borrador regenerado. Revisá el texto antes de emitir la Disposición.'
          : 'Borrador generado. Revisá el texto antes de emitir la Disposición.',
      );
    } catch (errorDesconocido) {
      await informarErrorDeEscritura(errorDesconocido);
    } finally {
      terminarOperacion();
    }
  }

  async function guardar() {
    if (!borrador || !puedeGuardar || !empezarOperacion()) return false;
    try {
      aplicarBorradorGuardado(await guardarBorradorDisposicionOP(
        expedienteId, documentoOpId, borrador,
      ));
      setConfirmacion('Borrador guardado.');
      return true;
    } catch (errorDesconocido) {
      await informarErrorDeEscritura(errorDesconocido);
      return false;
    } finally {
      terminarOperacion();
    }
  }

  async function informarErrorDeEscritura(causa: unknown) {
    if (!(causa instanceof ApiError) || causa.status !== 409) {
      setError(errorMensaje(causa));
      return;
    }
    try {
      const remoto = await obtenerBorradorDisposicionOP(expedienteId, documentoOpId);
      setObsoletoRemoto(Boolean(remoto?.obsoleto));
      if (cambioVersionBorrador(borradorGuardado.current, remoto)) {
        setConflicto({ remoto });
        return;
      }
    } catch {
      setError('No se pudo verificar el borrador guardado. Reintentá la consulta antes de continuar.');
      setConflicto({});
      return;
    }
    setError(errorMensaje(causa));
  }

  function editarBorrador(cambios: Partial<DisposicionBorrador>) {
    if (!visible.current || operacionEnCurso.current) return;
    visible.current = { ...visible.current, ...cambios };
    setBorrador(visible.current);
    setConfirmacion('');
  }

  function protegerSalida(continuar: () => void) {
    if (operacionEnCurso.current) return;
    if (hayCambiosBorrador(visible.current, borradorGuardado.current)) setSalida({ continuar });
    else continuar();
  }

  function descartarYContinuar() {
    if (!salida || operacionEnCurso.current) return;
    aplicarBorradorGuardado(conflicto?.remoto !== undefined ? conflicto.remoto : borradorGuardado.current);
    setSalida(undefined);
    setEditandoTexto(false);
    salida.continuar();
  }

  async function guardarYContinuar() {
    if (!salida || !(await guardar())) return;
    setSalida(undefined);
    setEditandoTexto(false);
    salida.continuar();
  }

  useEffect(() => {
    if (!abierto || emitida) return;
    registrarGuardia(protegerSalida);
    return () => registrarGuardia(null);
  });

  useEffect(() => {
    if (!abierto || !cambiosPendientes) return;
    const advertir = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', advertir);
    return () => window.removeEventListener('beforeunload', advertir);
  }, [abierto, cambiosPendientes]);

  async function emitir() {
    if (!puedeEmitirTexto || !borrador || operacionEnCurso.current) return;
    const normalizado = numero.trim();
    if (!normalizado) {
      setError('Ingresá el número institucional de la Disposición.');
      return;
    }
    if (!empezarOperacion()) return;
    try {
      const guardado = borradorGuardado.current;
      if (!guardado) return;
      const confirmada = await emitirDisposicionOP(expedienteId, documentoOpId, normalizado, guardado);
      if (!confirmada?.id_disposicion || !confirmada.numero_disposicion
          || confirmada.expediente_id !== expedienteId || confirmada.documento_op_id !== documentoOpId) {
        throw new Error('El backend no devolvió una confirmación de emisión para esta OP.');
      }
      setEmitida(confirmada);
      onActoActualizado(confirmada);
      aplicarBorradorGuardado(null);
      setConfirmacion(`Disposición ${confirmada.numero_disposicion} emitida correctamente.`);
    } catch (errorDesconocido) {
      await informarErrorDeEscritura(errorDesconocido);
    } finally {
      terminarOperacion();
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
    open={abierto} procesando={procesando} onCerrar={() => protegerSalida(onCerrar)} protegerSalidaTexto={protegerSalida}
    acciones={<>
      {onAbrirOP && <Button disabled={procesando} data-detalle-relacionado onClick={() => protegerSalida(onAbrirOP)}>Ver Orden de Pago</Button>}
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
      {salida && <Notice tone="warning" title="Hay cambios pendientes de guardar.">
        <div className="ds-actions">
          <Button disabled={!puedeGuardar || procesando} onClick={() => void guardarYContinuar()}>Guardar y continuar</Button>
          <Button disabled={procesando} onClick={descartarYContinuar}>Descartar cambios</Button>
          <Button disabled={procesando} onClick={() => setSalida(undefined)}>Cancelar</Button>
        </div>
      </Notice>}
      {obsoleto && <Notice tone="warning" title="Cambiaron los datos de origen.">
        Revisá los datos actuales y regenerá el borrador antes de emitir.
      </Notice>}
      {conflicto && <Notice tone="warning" title={conflicto.remoto === undefined
        ? 'No se pudo comprobar la versión guardada.'
        : 'Otro usuario u operación modificó el borrador.'}>
        <p>El texto y el número que tenés en pantalla se conservaron.</p>
        {conflicto.remoto && <details>
          <summary>Consultar el borrador vigente</summary>
          <p>Número propuesto: {conflicto.remoto.numero_disposicion || 'Sin numerar'}</p>
          {[conflicto.remoto.visto, conflicto.remoto.considerando, conflicto.remoto.dispone].map((texto, indice) =>
            <TextoDisposicion key={indice} texto={texto} />)}
          <Button disabled={procesando} onClick={() => {
            if (!window.confirm('Cargar el borrador vigente reemplazará el texto y el número que tenés en pantalla. ¿Continuar?')) return;
            aplicarBorradorGuardado(conflicto.remoto ?? null);
          }}>Cargar borrador vigente</Button>
        </details>}
        <Button disabled={procesando || cargando} onClick={() => void cargar()}>Volver a consultar</Button>
      </Notice>}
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
      ...(!emitida && borradorGuardado.current ? [
        ['Última modificación', formatearFechaHoraArgentina(borradorGuardado.current.actualizado)],
        ['Responsable de última modificación', borradorGuardado.current.actualizado_por_nombre],
      ] as [string, string | null][] : []),
      ...(emitida ? [['Objeto', emitida.objeto], ['Procedimiento', emitida.procedimiento_contratacion], ['Norma', emitida.norma_uc]] as [string, string][] : []),
    ]} />}
    texto={emitida ? (emitida.texto_emitido ? <TextoDisposicion texto={emitida.texto_emitido} /> : <p>Texto no registrado.</p>)
      : borrador ? <>
        <div className="d-editor-tools">
          {borradorGuardado.current && <p>
            Última modificación: {formatearFechaHoraArgentina(borradorGuardado.current.actualizado)}
            {borradorGuardado.current.actualizado_por_nombre && ` · ${borradorGuardado.current.actualizado_por_nombre}`}
          </p>}
          {cambiosPendientes && <Notice tone="warning" title="Cambios pendientes de guardar">
            Guardá el borrador antes de emitir.
          </Notice>}
          {borradorEditable && <div className="ds-actions">
            <Button disabled={procesando} aria-pressed={editandoTexto} onClick={() => {
              if (editandoTexto) protegerSalida(() => setEditandoTexto(false));
              else setEditandoTexto(true);
            }}>
              {editandoTexto ? 'Vista previa' : 'Editar texto'}
            </Button>
            <Button disabled={procesando || cargando || Boolean(conflicto)} onClick={() => void generar(true)}><RefreshCw aria-hidden="true" />Regenerar</Button>
            <Button disabled={procesando || !puedeGuardar}
              onClick={() => void guardar()}><Save aria-hidden="true" />Guardar borrador</Button>
            <Button variant="primary" disabled={procesando || !numero.trim() || !puedeEmitirTexto}
              onClick={() => void emitir()}><FileSignature aria-hidden="true" />Emitir Disposición</Button>
          </div>}
        </div>
        <div className="d-editor">
          {borradorEditable && <Field label="Número de disposición">{(props) => <input {...props}
            maxLength={255}
            disabled={procesando} value={numero} onChange={(event) => editarBorrador({ numero_disposicion: event.target.value })} placeholder="Ejemplo: 148/2026" />}</Field>}
          {!editandoTexto && !cambiosPendientes && vistaActual?.error && <Notice tone="danger" title={vistaActual.error}>
            <Button onClick={() => { setVistaWord(undefined); setRevisionVista((revision) => revision + 1); void cargar(); }}>Reintentar vista previa</Button>
          </Notice>}
          {!editandoTexto && consultarVista && !vistaActual && <p role="status">Preparando vista previa del Word…</p>}
          {!editandoTexto && !cambiosPendientes && vistaActual?.texto ? <TextoDisposicion texto={vistaActual.texto} />
            : campos.map((campo) => borradorEditable && editandoTexto ? <Field key={campo} label={campo.toUpperCase()}>{(props) => <textarea {...props} rows={5}
            disabled={procesando} value={borrador[campo]} onChange={(event) => editarBorrador({ [campo]: event.target.value })} />}</Field>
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
