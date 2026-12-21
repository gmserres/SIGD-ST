import { Button } from '../ui';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  consultarControlProveedorOP,
  consultarHabilitacionProveedorOP,
  ejecutarControlProveedorOP,
} from '../../api/controlProveedorOP';
import type {
  ControlProveedorOP,
  EstadoControlProveedorOP,
  EstadoHabilitacionProveedorOP,
  HabilitacionProveedorOP,
} from '../../api/controlProveedorOP';
import {
  RegularizarProveedorOPModal,
} from './RegularizarProveedorOPModal';

type ControlProveedorOPCardProps = {
  expedienteId: string;
  documentoOpId: string;
  nombreArchivo: string;
  seleccionadoPor: string;
  revisionProveedor: number;
  soloLectura?: boolean;
  permiteControl?: boolean;
  integradaEnOP?: boolean;
  onControlRegistrado?: () => void;
};

const etiquetasControl: Record<EstadoControlProveedorOP, string> = {
  COINCIDE: 'Coincide',
  CUIT_DIFERENTE: 'Proveedor diferente',
  NO_VERIFICABLE: 'No verificable',
  SIN_PROVEEDOR_SELECCIONADO: 'Sin proveedor seleccionado',
  SIN_SOLICITUD_ASOCIADA: 'Sin Solicitud asociada',
  CONTRATACION_NO_VERIFICABLE: 'Contratación no verificable',
  PROVEEDOR_CONTRATADO_INACTIVO: 'Proveedor contratado inactivo',
  REQUIERE_REGULARIZACION_OP: 'CUIT de liquidación diferente al contratado',
  OP_INVALIDADA: 'Liquidación invalidada',
};

const etiquetasHabilitacion:
Record<EstadoHabilitacionProveedorOP, string> = {
  HABILITADO: 'Habilitado',
  REQUIERE_REASIGNACION_PROVEEDOR: 'Requiere regularización',
  REQUIERE_SELECCION_PROVEEDOR: 'Requiere seleccionar proveedor',
  REQUIERE_NUEVO_CONTROL: 'Control pendiente',
  PROVEEDOR_NO_VERIFICABLE: 'Revisión requerida',
  SIN_SOLICITUD_ASOCIADA: 'Sin Solicitud asociada',
  CONTRATACION_NO_VERIFICABLE: 'Vincular liquidación a contratación',
  PROVEEDOR_CONTRATADO_INACTIVO: 'Proveedor contratado inactivo',
  REQUIERE_REGULARIZACION_OP: 'Regularizar la liquidación',
  OP_INVALIDADA: 'Liquidación invalidada',
};

function claseEstado(
  estado: EstadoHabilitacionProveedorOP,
): string {
  if (estado === 'HABILITADO') return 'green';
  if (
    estado === 'REQUIERE_REASIGNACION_PROVEEDOR'
    || estado === 'PROVEEDOR_NO_VERIFICABLE'
    || estado === 'REQUIERE_REGULARIZACION_OP'
    || estado === 'OP_INVALIDADA'
    || estado === 'CONTRATACION_NO_VERIFICABLE'
    || estado === 'PROVEEDOR_CONTRATADO_INACTIVO'
  ) {
    return 'red';
  }
  return 'yellow';
}

function mostrarCuit(cuit: string | null): string {
  if (!cuit) return 'No informado';

  const digitos = cuit.replace(/\D/g, '');
  if (digitos.length !== 11) return cuit;

  return (
    `${digitos.slice(0, 2)}-`
    + `${digitos.slice(2, 10)}-`
    + digitos.slice(10)
  );
}

const advertenciasHistoricas = new Map([
  ['La razón social detectada en la Orden de Pago difiere de la razón social del proveedor seleccionado.',
    'La razón social detectada en la Liquidación de Pago difiere de la razón social del proveedor seleccionado.'],
  ['La Orden de Pago no informa una razón social verificable.',
    'La Liquidación de Pago no informa una razón social verificable.'],
]);

function mostrarRazonSocial(razonSocial: string | null): string {
  return razonSocial?.trim() || 'Razón social documental no informada';
}

function mensajeError(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error ? error.message : fallback;
}

function etiquetaMaestro(
  habilitacion: HabilitacionProveedorOP,
): string | null {
  if (
    habilitacion.estado !== 'REQUIERE_REASIGNACION_PROVEEDOR'
    || habilitacion.proveedor_op_en_maestro === null
  ) {
    return null;
  }

  if (!habilitacion.proveedor_op_en_maestro) {
    return 'El proveedor documental no existe en el Maestro.';
  }
  if (habilitacion.proveedor_op_activo === false) {
    return 'El proveedor documental existe, pero está inactivo.';
  }
  return 'El proveedor documental existe y está activo.';
}

export function ControlProveedorOPCard({
  expedienteId,
  documentoOpId,
  nombreArchivo,
  seleccionadoPor,
  revisionProveedor,
  soloLectura = false,
  permiteControl = true,
  integradaEnOP = false,
  onControlRegistrado,
}: ControlProveedorOPCardProps) {
  const consultaActual = useRef(0);
  const [control, setControl] =
    useState<ControlProveedorOP | null>(null);
  const [habilitacion, setHabilitacion] =
    useState<HabilitacionProveedorOP | null>(null);
  const [cargando, setCargando] = useState(true);
  const [ejecutando, setEjecutando] = useState(false);
  const [errorControl, setErrorControl] = useState('');
  const [errorHabilitacion, setErrorHabilitacion] = useState('');
  const [errorAccion, setErrorAccion] = useState('');
  const [regularizando, setRegularizando] = useState(false);

  const cargar = useCallback(async () => {
    const numeroConsulta = consultaActual.current + 1;
    consultaActual.current = numeroConsulta;
    setCargando(true);
    setErrorControl('');
    setErrorHabilitacion('');
    const [resultadoControl, resultadoHabilitacion] =
      await Promise.allSettled([
        consultarControlProveedorOP(expedienteId, documentoOpId),
        consultarHabilitacionProveedorOP(
          expedienteId,
          documentoOpId,
          revisionProveedor,
        ),
      ]);

    if (consultaActual.current !== numeroConsulta) return;

    if (resultadoControl.status === 'fulfilled') {
      setControl(resultadoControl.value);
    } else {
      setControl(null);
      setErrorControl(mensajeError(
        resultadoControl.reason,
        'No fue posible reconstruir el control de proveedor.',
      ));
    }

    if (resultadoHabilitacion.status === 'fulfilled') {
      setHabilitacion(resultadoHabilitacion.value);
    } else {
      setHabilitacion(null);
      setErrorHabilitacion(mensajeError(
        resultadoHabilitacion.reason,
        'No fue posible evaluar la habilitación de esta liquidación.',
      ));
    }

    setCargando(false);
  }, [documentoOpId, expedienteId, revisionProveedor]);

  useEffect(() => {
    void cargar();
    return () => { ++consultaActual.current; };
  }, [cargar]);

  async function ejecutarControl() {
    if (soloLectura || !permiteControl) return;
    setEjecutando(true);
    setErrorAccion('');

    try {
      const nuevoControl = await ejecutarControlProveedorOP(
        expedienteId,
        documentoOpId,
      );
      setControl(nuevoControl);
      setErrorControl('');
      if (nuevoControl.estado === 'COINCIDE') onControlRegistrado?.();

    } catch (errorDesconocido) {
      setErrorAccion(mensajeError(
        errorDesconocido,
        'No fue posible ejecutar el control de proveedor.',
      ));
    } finally {
      setEjecutando(false);
    }
  }

  async function proveedorRegularizado() {
    setRegularizando(false);
  }

  const accionControl = habilitacion?.estado ===
    'REQUIERE_NUEVO_CONTROL'
    ? 'Controlar proveedor'
    : habilitacion?.estado === 'PROVEEDOR_NO_VERIFICABLE'
      ? 'Reintentar control'
      : null;
  const mostrarAccionControl = !soloLectura && permiteControl && Boolean(accionControl);
  const estadoMaestro = habilitacion
    ? etiquetaMaestro(habilitacion)
    : null;
  const puedeRegularizar = (
    control?.estado === 'CUIT_DIFERENTE'
    && habilitacion?.estado === 'REQUIERE_REASIGNACION_PROVEEDOR'
    && habilitacion.proveedor_op_en_maestro === true
    && habilitacion.proveedor_op_activo === true
    && habilitacion.proveedor_definitivo_id !== null
    && control.cuit_seleccionado !== null
    && control.cuit_detectado !== null
    && control.razon_social_seleccionada !== null
  );
  const impedimentoRegularizacion = habilitacion?.estado ===
    'REQUIERE_REASIGNACION_PROVEEDOR'
    ? habilitacion.proveedor_op_en_maestro === false
      ? (
        'El proveedor informado por la liquidación no existe en el Maestro de '
        + 'Proveedores. Regístrelo desde Administración y vuelva a '
        + 'consultar esta liquidación.'
      )
      : habilitacion.proveedor_op_activo === false
        ? (
          'El proveedor informado por la liquidación existe en el Maestro, pero '
          + 'está inactivo. Reactívelo desde Administración antes de '
          + 'regularizar la selección.'
        )
        : null
    : null;

  return (
    <section className="control-proveedor-op-card" id={integradaEnOP ? `control-proveedor-${documentoOpId}` : undefined}
      tabIndex={integradaEnOP ? -1 : undefined} aria-label={integradaEnOP ? 'Control administrativo del proveedor' : undefined}>
      <div className="control-proveedor-op-heading">
        <div>
          <span className="eyebrow">Proveedor de la liquidación</span>
          <strong>{integradaEnOP ? 'Control administrativo del proveedor' : nombreArchivo}</strong>
          {!integradaEnOP && <small>{documentoOpId}</small>}
        </div>
        {habilitacion && (
          <span
            className={`badge ${claseEstado(habilitacion.estado)}`}
          >
            {etiquetasHabilitacion[habilitacion.estado]}
          </span>
        )}
      </div>

      {cargando ? (
        <p className="empty">Consultando control de proveedor...</p>
      ) : (
        <>
          {control && (
            <>
              <p className="control-proveedor-op-evidence">
                {habilitacion?.control_proveedor_op_id
                  ? 'Evidencia administrativa vigente.'
                  : soloLectura ? 'Comparación reconstruida sin control administrativo registrado.'
                    : 'Comparación preliminar a partir de los datos disponibles.'}
              </p>
              <div className="control-proveedor-op-comparison">
                <div>
                  <span>{control.contratacion_id ? 'Proveedor contratado' : 'Proveedor seleccionado'}</span>
                  <strong>
                    {mostrarRazonSocial(
                      control.razon_social_seleccionada,
                    )}
                  </strong>
                  <small>
                    CUIT {mostrarCuit(control.cuit_seleccionado)}
                  </small>
                </div>
                <div>
                  <span>Detectado en la liquidación</span>
                  <strong>
                    {mostrarRazonSocial(
                      control.razon_social_detectada,
                    )}
                  </strong>
                  <small>
                    CUIT {mostrarCuit(control.cuit_detectado)}
                  </small>
                </div>
                <div className="control-proveedor-op-result">
                  <span>Comparación</span>
                  <strong>{etiquetasControl[control.estado]}</strong>
                </div>
              </div>
            </>
          )}

          {habilitacion && !soloLectura && (
            <div className="control-proveedor-op-message">
              <p>{habilitacion.mensaje}</p>
              {habilitacion.proxima_accion && !(mostrarAccionControl && habilitacion.estado === 'REQUIERE_NUEVO_CONTROL') && (
                <small>
                  Próxima acción: {habilitacion.proxima_accion}
                </small>
              )}
              {estadoMaestro && <small>{estadoMaestro}</small>}
            </div>
          )}

          {[...new Set(control?.advertencias.map((advertencia) => advertenciasHistoricas.get(advertencia) ?? advertencia))].map((advertencia) => (
            <p
              className="control-proveedor-op-warning"
              key={advertencia}
            >
              {advertencia}
            </p>
          ))}

          {impedimentoRegularizacion && !soloLectura && (
            <p className="control-proveedor-op-warning">
              {impedimentoRegularizacion}
            </p>
          )}

          {errorControl && (
            <div className="notice error">{errorControl}</div>
          )}
          {errorHabilitacion && (
            <div className="notice error">{errorHabilitacion}</div>
          )}
          {errorAccion && (
            <div className="notice error">{errorAccion}</div>
          )}

          <div className="control-proveedor-op-actions">
            {(errorControl || errorHabilitacion) && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => void cargar()}
                disabled={ejecutando}
              >
                Reintentar consulta
              </Button>
            )}
            {mostrarAccionControl && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => void ejecutarControl()}
                disabled={ejecutando}
              >
                {ejecutando ? 'Controlando...' : accionControl}
              </Button>
            )}
            {!soloLectura && permiteControl && puedeRegularizar && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => setRegularizando(true)}
              >
                Regularizar proveedor
              </Button>
            )}
          </div>
        </>
      )}

      {!soloLectura && permiteControl && regularizando
        && control
        && habilitacion?.proveedor_definitivo_id
        && control.cuit_seleccionado
        && control.cuit_detectado
        && control.razon_social_seleccionada && (
        <RegularizarProveedorOPModal
          expedienteId={expedienteId}
          proveedorId={habilitacion.proveedor_definitivo_id}
          seleccionadoPor={seleccionadoPor}
          proveedorActualRazonSocial={
            control.razon_social_seleccionada
          }
          proveedorActualCuit={control.cuit_seleccionado}
          proveedorDetectadoRazonSocial={
            control.razon_social_detectada
          }
          proveedorDetectadoCuit={control.cuit_detectado}
          onClose={() => setRegularizando(false)}
          onRegularizado={proveedorRegularizado}
        />
      )}
    </section>
  );
}
