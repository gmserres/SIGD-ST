import { EstablecimientosAdmin, SelectorEstablecimiento, type Establecimiento } from './components/EstablecimientosAdmin';
import { MesaControl, type ReferenciaMesa } from './components/MesaControl';
import { RespaldoSuna, useVistaPng } from './components/RespaldoSuna';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft,
  Building2,
  Bus,
  ChevronDown,
  CircleCheck,
  CircleDot,
  Circle,
  CircleX,
  ClipboardList,
  Download,
  FileText,
  FolderOpen,
  History,
  Landmark,
  LayoutDashboard,
  Settings,
  TriangleAlert,
} from 'lucide-react';
import { API_URL } from './api/config';
import { consultarArchivoDocumento, descargarArchivoDisposicion } from './api/documentos';
import { ApiError } from './api/apiError';
import { authenticatedFetch as fetch } from './api/auth';
import { respuestaDetalleVigente, suscribirRefrescoPorMutacion } from './api/mutationRefresh.mjs';
import { configurarZonaHorariaInstitucional, fechaInstitucionalISO as fechaLocalISO, formatearFechaArgentina, formatearFechaHoraArgentina } from './utils/fechas';
import { normalizarNumeroOP } from './utils/identidadOP';
import { HistorialActuaciones } from './components/ui/HistorialActuaciones';
import type { EventoHistorial, ReferenciaHistorial } from './utils/historial';
import { formatearCentavosARS, formatearMonedaARS, importeACentavos, sumarImportesCentavos } from './utils/moneda.mjs';
import { accionesOP, resolverConsultaValidacion, type EstadoConsultaValidacion } from './api/validacionAdministrativa.mjs';
import { AuthGate } from './components/AuthGate';
import { PanelBusquedaFiltros } from './components/PanelBusquedaFiltros';
import {
  ControlProveedorOPCard,
} from './components/proveedores/ControlProveedorOPCard';
import { DisposicionOPCard } from './components/disposiciones/DisposicionOPCard';
import { DisposicionesExpediente, idDisposicionLegacy } from './components/disposiciones/DisposicionesExpediente';
import { DatosDisposicion, ModalDisposicion } from './components/disposiciones/ModalDisposicion';
import { TextoDisposicion } from './components/disposiciones/TextoDisposicion';
import { etiquetaFondoInterviniente } from './utils/fondos';
import { esOPCandidata, estadoDisposicion } from './utils/disposicionesVista';
import { ProveedorActualCard } from './components/proveedores/ProveedorActualCard';
import { ProveedoresAdmin } from './components/proveedores/ProveedoresAdmin';
import { CompletitudExpedienteCard } from './components/expedientes/CompletitudExpedienteCard';
import { ConfiguracionInstitucional } from './components/expedientes/ConfiguracionInstitucional';
import { rutaConfiguracion } from './api/configuracionInstitucional';
import type { ParametrosInstitucionales } from './api/configuracionInstitucional';
import { ContratacionesAltaTable } from './components/expedientes/ContratacionesAltaTable';
import { ControlEconomicoContractual, EstadoContrato } from './components/expedientes/ControlEconomicoContractual';
import { ExpedienteEconomia } from './components/expedientes/ExpedienteEconomia';
import { Button, Checkbox, CompactTable, Field, Modal, Notice, SectionHeader, Stages, Tabs } from './components/ui';
import { DetalleDocumentoExpediente, TablaDocumentosExpediente } from './components/expedientes/DocumentosExpediente';
import { destinoDocumento, estadoDocumento, incorporacionOPHabilitada, puedeIncorporarDocumentos, recordarDocumentoVisitado, seleccionarContratoOP } from './utils/documentosExpediente';
import { formatearCUIT } from './utils/cuit';
import { nombreResponsableContrato } from './utils/contratacionesVista';
import { destinoProximaAccion, organizarPestanas, type SeccionDisposicion, type TabDetalle } from './utils/navegacionExpediente';
import { ControlEconomicoOPCard } from './components/expedientes/ControlEconomicoOPCard';
import { ChecklistFisicoModal, checklistFisicoVacio, ValidacionExpediente, type ChecklistFisico } from './components/expedientes/ValidacionExpediente';
import { estadoValidacionVista, evidenciaValidacion } from './utils/validacionVista';
import { UserMenu } from './components/ui/UserMenu';
import type { UsuarioSesion } from './api/auth';
import { listarContrataciones } from './api/contrataciones';
import type { Contratacion, ContratacionInput } from './api/contrataciones';
import { invalidarOP } from './api/contrataciones';
import {
  formalizarDisposicion,
  obtenerDisposicionOP,
  listarDisposicionesEmitidas,
} from './api/disposiciones';
import './styles.css';

const procedenciasDisponibles = [
  'SUNA',
  'MESA DE ENTRADA',
  'CORREO ELECTRÓNICO',
  'OTRA',
];
type FondoCatalogo = { codigo: string; denominacion: string; operativo: boolean };

type Pantalla = 'inicio' | 'nuevo' | 'expedientes' | 'detalle' | 'solicitudes' | 'administracion';
type TabGestionSolicitud = 'tramitacion' | 'historial';

const filtrosRapidosSolicitudes = [
  { value: 'todos', label: 'Todos' },
  {
    value: 'pendientes-de-decision',
    label: 'Pendientes de decisión',
  },
  { value: 'hoy', label: 'Hoy' },
  { value: 'validacion', label: 'Validación' },
  { value: 'disposicion', label: 'Disposición' },
  { value: 'finalizados', label: 'Finalizados' },
] as const;

const SIN_PRIORIDAD = '__SIN_PRIORIDAD__';

const filtrosAvanzadosSolicitudesIniciales = {
  establecimiento: '',
  fondo: '',
  prioridad: '',
  fechaDesde: '',
  fechaHasta: '',
};

type Expediente = {
  ejercicio?: number | null;
  id: string;
  numero_interno: string;
  numero_gdeba?: string | null;
  id_suna?: string | null;
  tipo_tramite: string;
  estado: string;
  establecimiento?: string | null;
  objeto?: string | null;
  numero_disposicion?: string | null;
  fecha_firma?: string | null;
  usuario_registro_firma?: string | null;
  fecha_archivo?: string | null;
  usuario_registro_archivo?: string | null;
  fecha_cierre?: string | null;
  usuario_registro_cierre?: string | null;
  registrado_cierre_en?: string | null;
  fecha_desistimiento?: string | null;
  usuario_registro_desistimiento?: string | null;
  registrado_desistimiento_en?: string | null;
  motivo_desistimiento?: string | null;
  solicitud_intervencion_id?: string | null;
  decision_administrativa_id?: string | null;
  creado: string;
};

type ProximaAccionExpediente = {
  expediente_id: string;
  codigo: string;
  etiqueta: string;
  descripcion: string;
  prioridad: number;
  documento_op_id: string | null;
  circuito_legacy: boolean;
};

type SolicitudIntervencion = {
  id_solicitud: string;
  numero_solicitud: string;
  procedencia: string;
  id_suna: string | null;
  fecha_ingreso: string;
  respaldo_nombre?: string | null;
  establecimiento: string;
  solicitante: string;
  motivo: string;
  prioridad: string;
  estado: string;
};

type DecisionAdministrativa = {
  id_decision: string;
  solicitud_intervencion_id: string;
  autoridad_decisora: string;
  fecha_decision: string;
  resultado: string;
  fundamento: string;
  fondo_interviniente: 'FONDO_COMPENSADOR' | 'CUFP' | 'OTRO' | null;
  descripcion_fondo: string | null;
  usuario_registrante: string;
};

type EventoTimelineSolicitud = {
  nivel: 'SOLICITUD' | 'EXPEDIENTE';
  solicitud_id: string;
  expediente_id: string | null;
  tipo: string;
  fecha_hora: string;
  precision_temporal: 'FECHA_HORA' | 'DIA';
  titulo: string;
  descripcion: string | null;
  usuario: string | null;
  entidad_origen: string;
  entidad_origen_id: string;
  documento_op_id: string | null;
  metadatos: Record<string, string | number | boolean | null>;
};

type Documento = {
  id: string;
  expediente_id: string;
  tipo: string;
  nombre_archivo: string;
  ruta: string;
  fecha_carga: string;
  observaciones?: string | null;
  tamano_bytes?: number | null;
  mime_type?: string | null;
  contratacion_id?: string | null;
  importe_bruto_op?: string | number | null;
  cuit_op?: string | null;
  numero_op?: string | null;
  estado_op?: 'VIGENTE' | 'PENDIENTE_IDENTIFICACION' | 'INVALIDADA' | null;
  motivo_invalidacion_op?: string | null;
  invalidada_en?: string | null;
  invalidada_por?: string | null;
  asociada_en?: string | null;
  asociada_por?: string | null;
};

type Validacion = {
  expediente_id: string;
  estado_general: string;
  errores: string[];
  advertencias: string[];
  controles: { control: string; estado: string; observacion?: string | null }[];
};

type ValidacionAdministrativa = {
  expediente_id: string;
  resultado: 'VALIDADA' | 'VALIDADA_CON_OBSERVACIONES';
  fecha_invalidacion: string | null;
  fecha_validacion?: string | null;
  usuario?: string | null;
  motivo_observacion?: string | null;
};

type DisposicionEmitida = import('./api/disposiciones').DisposicionEmitida;


type AnalisisOP = {
  expediente_id: string;
  modo: string;
  op_detectada: boolean;
  proveedor: string | null;
  cuit: string | null;
  fondo: string | null;
  liquidacion: string | null;
  documento_registrado?: { numero_op?: string | null } | null;
  fecha_op: string | null;
  importe_bruto: string | number | null;
  importe_neto: string | number | null;
  importe_total_retenciones?: string | number | null;
  valor_uc: number | string | null;
  contexto_uc?: { importe_base: string; vigencia_desde: string; vigencia_hasta: string | null } | null;
  norma_uc: string;
  cantidad_uc: number | null;
  procedimiento: string | null;
  encuadre_legal: string | null;
  documentos_comerciales: { tipo: string; letra: string; numero: string; fecha: string; importe: string | number }[];
  retenciones: { concepto: string; importe: string | number }[];
  validaciones: string[];
  advertencias: string[];
  faltantes: string[];
  bloqueos_deterministicos?: string[];
  advertencias_deterministicas?: string[];
};

function moneda(valor: number | string | null | undefined) {
  return formatearMonedaARS(valor);
}

function formatearCantidadUC(valor: string | number | null | undefined) {
  if (valor === null || valor === undefined || valor === '') return '-';

  const cantidad = typeof valor === 'number' ? valor : Number(valor);
  if (!Number.isFinite(cantidad)) return String(valor);

  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: true,
  }).format(cantidad);
}

function formatearFechaHora(valor: string) {
  return formatearFechaHoraArgentina(valor);
}

function formatearFecha(valor: string) {
  return formatearFechaArgentina(valor);
}

function normalizarTextoBusqueda(valor: unknown) {
  return String(valor ?? '')
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function bytes(valor?: number | null) {
  if (!valor) return '-';
  if (valor < 1024) return `${valor} B`;
  if (valor < 1024 * 1024) return `${(valor / 1024).toFixed(1)} KB`;
  return `${(valor / 1024 / 1024).toFixed(1)} MB`;
}

function etiquetaEstado(estado: string) {
  const mapa: Record<string, string> = {
    BORRADOR: 'Borrador',
    REGISTRADA: 'Registrada',
    DOCUMENTACION_EN_CARGA: 'Documentación',
    PENDIENTE_VALIDACION: 'Pendiente de validación',
    VALIDADO: 'Validado',
    DISPOSICION_EMITIDA: 'Disposición emitida',
    FIRMADO: 'Firmado',
    ARCHIVADO: 'Archivado',
    CERRADO: 'Cerrado',
    DESISTIDO: 'Desistido',
    PENDIENTE_REVALIDACION: 'Pendiente de revalidación',
    VALIDADA_CON_OBSERVACIONES: 'Validada con observaciones',
    CUIT_DIFERENTE: 'CUIT diferente',
    NO_VERIFICABLE: 'Documentación no verificable',
    COINCIDE: 'Coincide',
  };
  return mapa[estado] || estado;
}

function textoMetadata(metadatos: Record<string, string | number | boolean | null>, clave: string) {
  const valor = metadatos[clave];
  return typeof valor === 'string' && valor.trim() ? valor : null;
}

function identidadAdministrativaOP(metadatos: Record<string, string | number | boolean | null>) {
  const numero = textoMetadata(metadatos, 'numero_op');
  return numero ? `Liquidación ${normalizarNumeroOP(numero)}` : 'Liquidación sin número registrado';
}

function claseEstado(estado: string) {
  if (['VALIDADO', 'DISPOSICION_EMITIDA', 'FIRMADO', 'ARCHIVADO', 'CERRADO'].includes(estado)) return 'badge green';
  if (estado === 'DESISTIDO') return 'badge gray';
  if (['DOCUMENTACION_EN_CARGA', 'PENDIENTE_VALIDACION', 'BORRADOR'].includes(estado)) return 'badge yellow';
  return 'badge blue';
}

function estadoAdministrativo(
  exp: Expediente,
  validacionAdministrativa: ValidacionAdministrativa | null,
  consulta: EstadoConsultaValidacion,
) {
  if (exp.estado === 'VALIDADO' && consulta !== 'VIGENTE') {
    return { texto: textoValidacionAdministrativa[consulta], clase: 'badge yellow' };
  }
  if (
    exp.estado === 'VALIDADO'
    && validacionAdministrativa?.resultado
      === 'VALIDADA_CON_OBSERVACIONES'
    && validacionAdministrativa.fecha_invalidacion === null
  ) {
    return { texto: 'Validado con observaciones', clase: 'badge yellow' };
  }
  if (exp.estado === 'VALIDADO') return { texto: 'Validado', clase: 'badge green' };
  if (exp.estado === 'DISPOSICION_EMITIDA') return { texto: 'Disposición emitida', clase: 'badge green' };
  return { texto: etiquetaEstado(exp.estado), clase: claseEstado(exp.estado) };
}

const textoValidacionAdministrativa: Record<EstadoConsultaValidacion, string> = {
  CONSULTANDO: 'Consultando validación administrativa…',
  PENDIENTE: 'Validación administrativa pendiente',
  VIGENTE: 'Validación administrativa vigente',
  ERROR: 'No se pudo verificar la validación administrativa',
};

function IndicadorBinario({ completo }: { completo: boolean }) {
  return completo
    ? <CircleCheck className="inline-status-icon" aria-hidden="true" />
    : <Circle className="inline-status-icon" aria-hidden="true" />;
}


function diagnosticoIA(analisis: AnalisisOP | null) {
  if (!analisis || !analisis.op_detectada) {
    return { color: 'rojo', etiqueta: 'Sin análisis documental', riesgo: 'ALTO', porcentaje: 0, resumen: 'Todavía no hay datos suficientes para emitir un diagnóstico.', recomendacion: 'Cargar una Liquidación de Pago y ejecutar el análisis documental.', accion: 'Analizar documentación' };
  }

  if (analisis.bloqueos_deterministicos?.length) {
    return {
      color: 'rojo',
      etiqueta: 'Bloqueo administrativo',
      riesgo: 'ALTO',
      porcentaje: 0,
      resumen: analisis.bloqueos_deterministicos.join(' '),
      recomendacion: 'No continuar hasta resolver los bloqueos determinísticos informados por el backend.',
      accion: 'Regularizar la liquidación',
    };
  }

  const checks = [
    !!analisis.proveedor,
    !!analisis.cuit,
    !!analisis.importe_bruto,
    !!analisis.importe_neto,
    analisis.documentos_comerciales.length > 0,
    analisis.retenciones.length > 0,
    !analisis.faltantes.includes('Remito o conformidad firmada'),
    !analisis.faltantes.includes('Validación CAE'),
    !analisis.faltantes.includes('Certificado Fiscal ARBA'),
    !analisis.faltantes.includes('Constancia ARCA'),
  ];

  const completados = checks.filter(Boolean).length;
  const porcentaje = Math.round((completados / checks.length) * 100);
  const tieneEconomia = analisis.documentos_comerciales.length > 0 && !!analisis.importe_bruto;
  const faltantesCriticos = analisis.faltantes.length;

  if (porcentaje >= 85 && faltantesCriticos <= 1) {
    return { color: 'verde', etiqueta: 'Consistencia económica', riesgo: 'BAJO', porcentaje, resumen: `Se analizó la Liquidación de Pago ${normalizarNumeroOP(analisis.documento_registrado?.numero_op ?? analisis.liquidacion)} y no observo inconsistencias económicas relevantes.`, recomendacion: 'Revisá por separado la documentación, la validación administrativa y los impedimentos de emisión.', accion: 'Revisar requisitos' };
  }

  if (tieneEconomia) {
    return { color: 'amarillo', etiqueta: 'Completar documentación', riesgo: 'MEDIO', porcentaje, resumen: `Se revisó la Liquidación de Pago ${normalizarNumeroOP(analisis.documento_registrado?.numero_op ?? analisis.liquidacion)}. Las facturas detectadas son consistentes con el monto total, pero todavía hay documentación pendiente.`, recomendacion: 'Solicitar o cargar los faltantes antes de emitir disposición.', accion: 'Completar documentación' };
  }

  return { color: 'rojo', etiqueta: 'Requiere revisión', riesgo: 'ALTO', porcentaje, resumen: 'No cuento con información suficiente para recomendar el avance del expediente.', recomendacion: 'Revisar la documentación cargada antes de continuar.', accion: 'Revisión documental' };
}


function sumarFacturas(analisis: AnalisisOP | null) {
  if (!analisis) return null;
  return sumarImportesCentavos(analisis.documentos_comerciales.map((documento) => documento.importe));
}

function comparacionDocumental(analisis: AnalisisOP | null) {
  const totalOpCentavos = analisis ? importeACentavos(analisis.importe_bruto) : null;
  if (!analisis || !analisis.op_detectada || totalOpCentavos === null || totalOpCentavos <= 0n) {
    return {
      estado: 'Sin datos',
      color: 'rojo',
      totalOpCentavos: null as bigint | null,
      totalFacturasCentavos: null as bigint | null,
      diferenciaCentavos: null as bigint | null,
      mensaje: 'No hay información suficiente para comparar la liquidación y las facturas.',
    };
  }

  const totalFacturasCentavos = sumarFacturas(analisis);

  if (totalFacturasCentavos === null || totalFacturasCentavos === 0n) {
    return {
      estado: 'Pendiente',
      color: 'amarillo',
      totalOpCentavos,
      totalFacturasCentavos: null as bigint | null,
      diferenciaCentavos: null as bigint | null,
      mensaje: 'No se detectaron facturas liquidadas para comparar.',
    };
  }

  const diferenciaCentavos = totalFacturasCentavos - totalOpCentavos;

  if (diferenciaCentavos >= -100n && diferenciaCentavos <= 100n) {
    return {
      estado: 'Consistente',
      color: 'verde',
      totalOpCentavos,
      totalFacturasCentavos,
      diferenciaCentavos: 0n,
      mensaje: 'La suma de facturas coincide con el monto total de la liquidación.',
    };
  }

  return {
    estado: 'Inconsistente',
    color: 'rojo',
    totalOpCentavos,
    totalFacturasCentavos,
    diferenciaCentavos,
    mensaje: 'La suma de facturas no coincide con el monto total de la liquidación.',
  };
}

function confiabilidadIA(analisis: AnalisisOP | null) {
  if (!analisis || !analisis.op_detectada) return { valor: 0, prioridad: 'ALTA' };

  let puntaje = 0;
  if (analisis.op_detectada) puntaje += 15;
  if (analisis.proveedor) puntaje += 10;
  if (analisis.cuit) puntaje += 10;
  if (analisis.importe_bruto) puntaje += 10;
  if (analisis.importe_neto) puntaje += 10;
  if (analisis.documentos_comerciales.length > 0) puntaje += 15;

  const comp = comparacionDocumental(analisis);
  if (comp.estado === 'Consistente') puntaje += 20;
  if (analisis.retenciones.length > 0) puntaje += 5;

  puntaje = Math.max(0, Math.min(100, puntaje - Math.min(analisis.faltantes.length * 3, 15)));

  let prioridad = 'BAJA';
  if (analisis.bloqueos_deterministicos?.length || comp.estado === 'Inconsistente' || puntaje < 45) prioridad = 'ALTA';
  else if (analisis.faltantes.length >= 3 || puntaje < 80) prioridad = 'MEDIA';

  return { valor: puntaje, prioridad };
}


async function obtenerMensajeError(res: Response) {
  try {
    const data = await res.json();
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail)) {
      const mensajes = data.detail
        .map((item: { loc?: unknown[]; msg?: string; type?: string }) => {
          const esFechaIngreso = item.loc?.includes('fecha_ingreso');
          const esErrorFecha = /^(date|datetime)_/.test(item.type || '');
          if (esFechaIngreso && esErrorFecha) return 'La fecha de ingreso no es válida.';
          return item.msg;
        })
        .filter(Boolean);
      if (mensajes.length) return mensajes.join(' ');
    }
    if (data.detail?.mensaje) {
      const errores = data.detail.errores?.length ? ` ${data.detail.errores.join(' ')}` : '';
      const advertencias = data.detail.advertencias?.length ? ` ${data.detail.advertencias.join(' ')}` : '';
      return `${data.detail.mensaje}${errores}${advertencias}`;
    }
    return 'Ocurrió un error.';
  } catch {
    return 'Ocurrió un error.';
  }
}

function App({ usuarioSesion, onLogout }: { usuarioSesion: UsuarioSesion; onLogout: () => Promise<void> }) {
  const solicitudAnalisisActual = useRef(0);
  const solicitudTimelineActual = useRef(0);
  const solicitudDetalleActual = useRef(0);
  const solicitudRefrescoDetalleActual = useRef(0);
  const solicitudExpedientesActual = useRef(0);
  const [revisionDetalle, setRevisionDetalle] = useState(0);
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const [retornoMesa, setRetornoMesa] = useState(false);
  const navegacionMesa = useRef(0);
  const posicionMesa = useRef<number | null>(null);
  const restaurarPosicionMesa = useCallback(() => {
    if (posicionMesa.current === null) return;
    window.scrollTo(0, posicionMesa.current);
    posicionMesa.current = null;
  }, []);
  const listasInicializadas = useRef(false);
  const guardiaBorrador = useRef<((continuar: () => void) => void) | null>(null);
  const registrarGuardiaBorrador = useCallback((guardia: typeof guardiaBorrador.current) => {
    guardiaBorrador.current = guardia;
  }, []);
  function protegerNavegacion(continuar: () => void) {
    ++consultaContinuidad.current;
    if (guardiaBorrador.current) guardiaBorrador.current(continuar);
    else continuar();
  }
  async function salirConGuardia() {
    protegerNavegacion(() => { void onLogout(); });
  }
  const [tabDetalle, setTabDetalle] = useState<TabDetalle>('workflow');
  const [seccionDisposicion, setSeccionDisposicion] = useState<SeccionDisposicion>('general');
  const seccionDisposicionVisible = useRef<SeccionDisposicion>('general');
  const retornoDetalleModal = useRef<{ tab: TabDetalle; scroll: number; foco: HTMLElement | null } | null>(null);
  const consultaContinuidad = useRef(0);
  const [contratacionDetalle, setContratacionDetalle] = useState<string | null>(null);
  const [mostrarAnalisis, setMostrarAnalisis] = useState(false);
  const [expedientes, setExpedientes] = useState<Expediente[]>([]);
  const [proximasAcciones, setProximasAcciones] = useState<
    Record<string, ProximaAccionExpediente>
  >({});
  const [cargandoExpedientes, setCargandoExpedientes] = useState(false);
  const [errorExpedientes, setErrorExpedientes] = useState('');
  const [seleccionado, setSeleccionado] = useState<Expediente | null>(null);
  const [edicionNumeros, setEdicionNumeros] = useState<{ interno: string; gdeba: string; ejercicio?: number } | null>(null);
  const [guardandoNumeros, setGuardandoNumeros] = useState(false);
  const [errorNumeros, setErrorNumeros] = useState('');
  const [contrataciones, setContrataciones] = useState<Contratacion[]>([]);
  const [errorCargaDetalle, setErrorCargaDetalle] = useState('');
  const [contratacionesAlta, setContratacionesAlta] = useState<ContratacionInput[]>([]);
  const [contratacionesDecision, setContratacionesDecision] = useState<ContratacionInput[]>([]);
  const [contratacionOPSeleccionada, setContratacionOPSeleccionada] = useState('');
  const [documentoDetalle, setDocumentoDetalle] = useState<string | null>(null);
  const documentoEnConsulta = useRef<string | null>(null);
  documentoEnConsulta.current = documentoDetalle;
  const [destinoDocumentoOP, setDestinoDocumentoOP] = useState<{ id: string; seccion: 'analisis' | 'proveedor' } | null>(null);
  const [documentosVisitados, setDocumentosVisitados] = useState<string[]>([]);
  const [incorporacion, setIncorporacion] = useState<'op' | 'documento' | null>(null);
  const inputArchivoOP = useRef<HTMLInputElement>(null);
  const inputArchivoDoc = useRef<HTMLInputElement>(null);
  const [invalidacionesOP, setInvalidacionesOP] = useState<Record<string, { motivo: string; confirmado: boolean } | undefined>>({});
  const invalidandoOP = useRef(new Set<string>());
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [timeline, setTimeline] = useState<EventoHistorial[]>([]);
  const retornoHistorial = useRef<{ boton: HTMLButtonElement; scrollY: number } | null>(null);
  const [analisis, setAnalisis] = useState<AnalisisOP | null>(null);
  const [cargandoAnalisis, setCargandoAnalisis] = useState(false);
  const [errorAnalisis, setErrorAnalisis] = useState('');
  const [validacion, setValidacion] = useState<Validacion | null>(null);
  const [validacionAdministrativa, setValidacionAdministrativa] =
    useState<ValidacionAdministrativa | null>(null);
  const [consultaValidacion, setConsultaValidacion] = useState<EstadoConsultaValidacion>('CONSULTANDO');
  const solicitudValidacionActual = useRef(0);
  const solicitudControlesActual = useRef(0);
  const expedienteDetalleActual = useRef<string | null>(null);
  const [disposicionEmitidaDetalle, setDisposicionEmitidaDetalle] = useState<DisposicionEmitida | null>(null);
  const [disposicionesEmitidas, setDisposicionesEmitidas] = useState<DisposicionEmitida[]>([]);
  const [cargandoDisposicionEmitida, setCargandoDisposicionEmitida] = useState(false);
  const [errorDisposicionEmitida, setErrorDisposicionEmitida] = useState('');
  const [errorDescargaDisposicion, setErrorDescargaDisposicion] = useState('');
  const [detalleDisposicion, setDetalleDisposicion] = useState<string | null>(null);
  const [origenRelacionado, setOrigenRelacionado] = useState<{ tipo: 'op' | 'disposicion'; id: string; seccion?: SeccionDisposicion } | null>(null);
  const [fechaFirma, setFechaFirma] = useState('');
  const [registrandoFirma, setRegistrandoFirma] = useState(false);
  const firmaEnCurso = useRef(false);
  const [mensajeFirma, setMensajeFirma] = useState<{
    texto: string;
    tipo: 'ok' | 'error';
  } | null>(null);
  const [fechaArchivo, setFechaArchivo] = useState('');
  const [registrandoArchivo, setRegistrandoArchivo] = useState(false);
  const [checklistFisico, setChecklistFisico] = useState<ChecklistFisico>(checklistFisicoVacio);
  const [consultaControles, setConsultaControles] = useState<'CONSULTANDO' | 'ERROR' | 'LISTA'>('CONSULTANDO');
  const [guardandoChecklist, setGuardandoChecklist] = useState(false);
  const checklistTrigger = useRef<HTMLButtonElement>(null);
  const [mostrarChecklistFisico, setMostrarChecklistFisico] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [mensajeTipo, setMensajeTipo] = useState<'ok' | 'error' | 'info'>('info');
  const [solicitudes, setSolicitudes] = useState<SolicitudIntervencion[]>([]);
  const [busquedaSolicitudes, setBusquedaSolicitudes] = useState('');
  const [filtroRapidoSolicitudes, setFiltroRapidoSolicitudes] =
    useState('todos');
  const [
    filtrosAvanzadosSolicitudes,
    setFiltrosAvanzadosSolicitudes,
  ] = useState(filtrosAvanzadosSolicitudesIniciales);

  function limpiarFiltrosSolicitudes() {
    setBusquedaSolicitudes('');
    setFiltroRapidoSolicitudes('todos');
    setFiltrosAvanzadosSolicitudes(filtrosAvanzadosSolicitudesIniciales);
  }

  const [solicitudSeleccionada, setSolicitudSeleccionada] = useState<SolicitudIntervencion | null>(null);
  const [mostrarFormularioSolicitud, setMostrarFormularioSolicitud] = useState(false);
  const [tabGestionSolicitud, setTabGestionSolicitud] = useState<TabGestionSolicitud>('tramitacion');
  const [informacionAdministrativaExpandida, setInformacionAdministrativaExpandida] = useState(true);
  const [solicitudOrigenExpediente, setSolicitudOrigenExpediente] = useState<SolicitudIntervencion | null>(null);
  const [decisionOrigenExpediente, setDecisionOrigenExpediente] = useState<DecisionAdministrativa | null>(null);
  const [cargandoSolicitudes, setCargandoSolicitudes] = useState(false);
  const [guardandoSolicitud, setGuardandoSolicitud] = useState(false);
  const [errorSolicitudes, setErrorSolicitudes] = useState('');
  const [errorCargaSolicitudes, setErrorCargaSolicitudes] = useState('');

  const [decisiones, setDecisiones] = useState<DecisionAdministrativa[]>([]);
  const [decisionesMesa, setDecisionesMesa] = useState<DecisionAdministrativa[]>([]);
  const [cargandoDecisiones, setCargandoDecisiones] = useState(false);
  const [guardandoDecision, setGuardandoDecision] = useState(false);
  const [errorDecisiones, setErrorDecisiones] = useState('');
  const [timelineSolicitud, setTimelineSolicitud] =
    useState<EventoTimelineSolicitud[]>([]);
  const [cargandoTimelineSolicitud, setCargandoTimelineSolicitud] =
    useState(false);
  const [errorTimelineSolicitud, setErrorTimelineSolicitud] = useState('');
  const [decisionAutoridad, setDecisionAutoridad] = useState('');
  const [decisionFecha, setDecisionFecha] = useState('');
  const [decisionResultado, setDecisionResultado] = useState('');
  const [decisionFundamento, setDecisionFundamento] = useState('');
  const [decisionFondoInterviniente, setDecisionFondoInterviniente] = useState('');
  const [decisionDescripcionFondo, setDecisionDescripcionFondo] = useState('');
  const decisionUsuarioRegistrante = usuarioSesion?.nombre || 'Usuario autenticado';
  const [decisionRecienCreadaId, setDecisionRecienCreadaId] = useState<string | null>(null);

  const [decisionExpedienteActiva, setDecisionExpedienteActiva] = useState<string | null>(null);
  const [expedienteDecisionNumeroInterno, setExpedienteDecisionNumeroInterno] = useState('');
  const [expedienteDecisionNumeroGdeba, setExpedienteDecisionNumeroGdeba] = useState('');
  const [guardandoExpedienteDecision, setGuardandoExpedienteDecision] = useState(false);
  const [errorExpedienteDecision, setErrorExpedienteDecision] = useState('');

  const [catalogoAutoridadesDecisoras, setCatalogoAutoridadesDecisoras] = useState<string[]>([]);
  const [catalogoResultadosDecision, setCatalogoResultadosDecision] = useState<string[]>([]);

  const [archivoSuna, setArchivoSuna] = useState<File | null>(null);
  const [duplicadoSuna, setDuplicadoSuna] = useState<SolicitudIntervencion | null>(null);
  const [establecimientosSuna, setEstablecimientosSuna] = useState<Establecimiento[]>([]);
  const [conflictoSuna, setConflictoSuna] = useState(false);
  const [avisoDuplicadoSuna, setAvisoDuplicadoSuna] = useState(false);
  const duplicadosAdvertidos = useRef(new Set<string>());
  const duplicadosConfirmados = useRef(new Map<string, SolicitudIntervencion | null>());
  const vistaSuna = useVistaPng(archivoSuna);
  const [solicitudProcedencia, setSolicitudProcedencia] = useState('');
  const [solicitudIdSuna, setSolicitudIdSuna] = useState('');
  const [solicitudFechaIngreso, setSolicitudFechaIngreso] = useState('');
  const [solicitudEstablecimiento, setSolicitudEstablecimiento] = useState('');
  const [solicitudSolicitante, setSolicitudSolicitante] = useState('');
  const [solicitudMotivo, setSolicitudMotivo] = useState('');
  const [solicitudPrioridad, setSolicitudPrioridad] = useState('');

  const [numeroInterno, setNumeroInterno] = useState('');
  const [parametrosInstitucionales, setParametrosInstitucionales] = useState<ParametrosInstitucionales | null>(null);
  const [catalogoFondos, setCatalogoFondos] = useState<FondoCatalogo[]>([]);
  const [ejercicioAlta, setEjercicioAlta] = useState<number>();
  const [ejercicioDecision, setEjercicioDecision] = useState<number>();
  const [numeroGdeba, setNumeroGdeba] = useState('');
  const [idSuna, setIdSuna] = useState('45872');
  const [establecimiento, setEstablecimiento] = useState('');
  const [establecimientoIds, setEstablecimientoIds] = useState<string[]>([]);
  const [objeto, setObjeto] = useState('Recambio total de cañerías de agua fría');


  const [archivoOP, setArchivoOP] = useState<File | null>(null);
  const [subiendoOP, setSubiendoOP] = useState(false);
  const [archivoDoc, setArchivoDoc] = useState<File | null>(null);
  const [subiendoDoc, setSubiendoDoc] = useState(false);
  const [tipoDoc, setTipoDoc] = useState('FACTURA');
  const [motivoObservacion, setMotivoObservacion] = useState('');

  useEffect(() => {
    const vigentes = contrataciones.filter((item) => item.estado === 'VIGENTE');
    setContratacionOPSeleccionada((actual) => seleccionarContratoOP(vigentes, actual));
  }, [contrataciones]);

  const opcionesEstablecimientoSolicitudes = useMemo(
    () =>
      Array.from(
        new Set(
          solicitudes
            .map((solicitud) => solicitud.establecimiento.trim())
            .filter(Boolean),
        ),
      )
        .sort((a, b) => a.localeCompare(b, 'es'))
        .map((establecimiento) => ({
          value: establecimiento,
          label: establecimiento,
        })),
    [solicitudes],
  );

  const opcionesFondoSolicitudes = useMemo(
    () =>
      Array.from(
        new Set(
          decisionesMesa
            .map((decision) => decision.fondo_interviniente)
            .filter((fondo): fondo is NonNullable<
              DecisionAdministrativa['fondo_interviniente']
            > => Boolean(fondo)),
        ),
      )
        .sort((a, b) =>
          etiquetaFondoInterviniente(a).localeCompare(
            etiquetaFondoInterviniente(b),
            'es',
          ),
        )
        .map((fondo) => ({
          value: fondo,
          label: etiquetaFondoInterviniente(fondo),
        })),
    [decisionesMesa],
  );

  const opcionesPrioridadSolicitudes = useMemo(() => {
    const prioridades = Array.from(
      new Set(
        solicitudes
          .map((solicitud) => solicitud.prioridad.trim())
          .filter(Boolean),
      ),
    )
      .sort((a, b) => a.localeCompare(b, 'es'))
      .map((prioridad) => ({
        value: prioridad,
        label: prioridad,
      }));

    const existenSolicitudesSinPrioridad = solicitudes.some(
      (solicitud) => !solicitud.prioridad.trim(),
    );

    return existenSolicitudesSinPrioridad
      ? [
          ...prioridades,
          { value: SIN_PRIORIDAD, label: 'Sin prioridad' },
        ]
      : prioridades;
  }, [solicitudes]);

  const configuracionFiltrosAvanzadosSolicitudes = [
    {
      key: 'establecimiento',
      label: 'Establecimiento',
      type: 'select' as const,
      placeholder: 'Todos',
      options: opcionesEstablecimientoSolicitudes,
    },
    {
      key: 'fondo',
      label: 'Fondo',
      type: 'select' as const,
      placeholder: 'Todos',
      options: opcionesFondoSolicitudes,
    },
    {
      key: 'prioridad',
      label: 'Prioridad',
      type: 'select' as const,
      placeholder: 'Todas',
      options: opcionesPrioridadSolicitudes,
    },
    {
      key: 'fechaDesde',
      label: 'Fecha desde',
      type: 'date' as const,
    },
    {
      key: 'fechaHasta',
      label: 'Fecha hasta',
      type: 'date' as const,
    },
  ];

  const busquedaSolicitudesNormalizada =
    normalizarTextoBusqueda(busquedaSolicitudes);

  const filtrosActivosSolicitudes: {
    key: string;
    label: string;
    onRemove: () => void;
  }[] = [];

  if (busquedaSolicitudesNormalizada) {
    filtrosActivosSolicitudes.push({
      key: 'busqueda',
      label: `Búsqueda: ${busquedaSolicitudes}`,
      onRemove: () => setBusquedaSolicitudes(''),
    });
  }

  if (filtroRapidoSolicitudes !== 'todos') {
    const filtroRapidoActivo = filtrosRapidosSolicitudes.find(
      (filtro) => filtro.value === filtroRapidoSolicitudes,
    );

    if (filtroRapidoActivo) {
      filtrosActivosSolicitudes.push({
        key: 'filtro-rapido',
        label: filtroRapidoActivo.label,
        onRemove: () => setFiltroRapidoSolicitudes('todos'),
      });
    }
  }

  if (filtrosAvanzadosSolicitudes.establecimiento) {
    filtrosActivosSolicitudes.push({
      key: 'establecimiento',
      label: `Establecimiento: ${filtrosAvanzadosSolicitudes.establecimiento}`,
      onRemove: () =>
        setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
          ...filtrosActuales,
          establecimiento: '',
        })),
    });
  }

  if (filtrosAvanzadosSolicitudes.fondo) {
    filtrosActivosSolicitudes.push({
      key: 'fondo',
      label: `Fondo: ${etiquetaFondoInterviniente(
        filtrosAvanzadosSolicitudes.fondo,
      )}`,
      onRemove: () =>
        setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
          ...filtrosActuales,
          fondo: '',
        })),
    });
  }

  if (filtrosAvanzadosSolicitudes.prioridad) {
    const prioridadActiva =
      filtrosAvanzadosSolicitudes.prioridad === SIN_PRIORIDAD
        ? 'Sin prioridad'
        : filtrosAvanzadosSolicitudes.prioridad;

    filtrosActivosSolicitudes.push({
      key: 'prioridad',
      label: `Prioridad: ${prioridadActiva}`,
      onRemove: () =>
        setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
          ...filtrosActuales,
          prioridad: '',
        })),
    });
  }

  if (filtrosAvanzadosSolicitudes.fechaDesde) {
    filtrosActivosSolicitudes.push({
      key: 'fecha-desde',
      label: `Desde: ${formatearFecha(
        filtrosAvanzadosSolicitudes.fechaDesde,
      )}`,
      onRemove: () =>
        setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
          ...filtrosActuales,
          fechaDesde: '',
        })),
    });
  }

  if (filtrosAvanzadosSolicitudes.fechaHasta) {
    filtrosActivosSolicitudes.push({
      key: 'fecha-hasta',
      label: `Hasta: ${formatearFecha(
        filtrosAvanzadosSolicitudes.fechaHasta,
      )}`,
      onRemove: () =>
        setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
          ...filtrosActuales,
          fechaHasta: '',
        })),
    });
  }

  const filtrosAvanzadosSolicitudesActivos = Object.values(
    filtrosAvanzadosSolicitudes,
  ).some(Boolean);

  const filtrosSolicitudesActivos =
    Boolean(busquedaSolicitudesNormalizada) ||
    filtroRapidoSolicitudes !== 'todos' ||
    filtrosAvanzadosSolicitudesActivos;

  const solicitudesFiltradas = useMemo(() => {
    return solicitudes.filter((solicitud) => {
      const coincideBusqueda =
        !busquedaSolicitudesNormalizada ||
        [
          solicitud.numero_solicitud,
          solicitud.establecimiento,
          solicitud.id_suna,
          solicitud.solicitante,
        ].some((campo) =>
          normalizarTextoBusqueda(campo).includes(
            busquedaSolicitudesNormalizada,
          ),
        );

      if (!coincideBusqueda) {
        return false;
      }

      if (
        filtrosAvanzadosSolicitudes.establecimiento &&
        solicitud.establecimiento !==
          filtrosAvanzadosSolicitudes.establecimiento
      ) {
        return false;
      }

      if (
        filtrosAvanzadosSolicitudes.prioridad === SIN_PRIORIDAD
          ? Boolean(solicitud.prioridad.trim())
          : filtrosAvanzadosSolicitudes.prioridad &&
            solicitud.prioridad !== filtrosAvanzadosSolicitudes.prioridad
      ) {
        return false;
      }

      if (
        filtrosAvanzadosSolicitudes.fechaDesde &&
        solicitud.fecha_ingreso < filtrosAvanzadosSolicitudes.fechaDesde
      ) {
        return false;
      }

      if (
        filtrosAvanzadosSolicitudes.fechaHasta &&
        solicitud.fecha_ingreso > filtrosAvanzadosSolicitudes.fechaHasta
      ) {
        return false;
      }

      const decisionesSolicitud = decisionesMesa.filter(
        (decision) =>
          decision.solicitud_intervencion_id ===
          solicitud.id_solicitud,
      );

      if (
        filtrosAvanzadosSolicitudes.fondo &&
        !decisionesSolicitud.some(
          (decision) =>
            decision.fondo_interviniente ===
            filtrosAvanzadosSolicitudes.fondo,
        )
      ) {
        return false;
      }

      const tieneDecision = decisionesSolicitud.length > 0;

      const expedientesSolicitud = expedientes.filter(
        (expediente) =>
          expediente.solicitud_intervencion_id ===
          solicitud.id_solicitud,
      );

      switch (filtroRapidoSolicitudes) {
        case 'pendientes-de-decision':
          return !tieneDecision;
        case 'hoy':
          return solicitud.fecha_ingreso === fechaLocalISO();
        case 'validacion':
          return expedientesSolicitud.some((expediente) =>
            [
              'PENDIENTE_VALIDACION',
              'PENDIENTE_REVALIDACION',
            ].includes(expediente.estado),
          );
        case 'disposicion':
          return expedientesSolicitud.some(
            (expediente) => expediente.estado === 'VALIDADO',
          );
        case 'finalizados':
          return expedientesSolicitud.some(
            (expediente) => expediente.estado === 'ARCHIVADO',
          );
        default:
          return true;
      }
    });
  }, [
    solicitudes,
    busquedaSolicitudesNormalizada,
    filtroRapidoSolicitudes,
    filtrosAvanzadosSolicitudes,
    decisionesMesa,
    expedientes,
  ]);

  function avisar(texto: string, tipo: 'ok' | 'error' | 'info' = 'info') {
    setMensaje(texto);
    setMensajeTipo(tipo);
  }

  async function cargarCatalogosIntervencion() {
    async function cargarCatalogo(
      ruta: string,
      asignar: (valores: string[]) => void,
    ) {
      try {
        const res = await fetch(`${API_URL}${ruta}`);
        if (!res.ok) return;
        asignar(await res.json());
      } catch {
        asignar([]);
      }
    }

    await Promise.all([
      fetch(`${API_URL}${rutaConfiguracion}/parametros`).then(async (res) => {
        if (res.ok) {
          const parametros: ParametrosInstitucionales = await res.json();
          configurarZonaHorariaInstitucional(parametros.zona_horaria);
          setParametrosInstitucionales(parametros);
        }
      }).catch(() => setParametrosInstitucionales(null)),
      fetch(`${API_URL}/catalogos/fondos-operativos`).then(async (res) => {
        if (res.ok) setCatalogoFondos(await res.json());
      }).catch(() => setCatalogoFondos([])),
      fetch(`${API_URL}/catalogos/establecimientos`)
        .then(async (res) => setEstablecimientosSuna(res.ok ? await res.json() : []))
        .catch(() => setEstablecimientosSuna([])),
      cargarCatalogo('/catalogos/autoridades-decisoras', setCatalogoAutoridadesDecisoras),
      cargarCatalogo('/catalogos/resultados-decision', setCatalogoResultadosDecision),
    ]);
  }

  async function cargarExpedientes() {
    const solicitud = ++solicitudExpedientesActual.current;
    setCargandoExpedientes(true);
    setErrorExpedientes('');

    try {
      const [res, accionesRes] = await Promise.all([
        fetch(`${API_URL}/expedientes`),
        fetch(`${API_URL}/expedientes/proximas-acciones`),
      ]);
      if (!res.ok || !accionesRes.ok) {
        if (solicitud !== solicitudExpedientesActual.current) return;
        setExpedientes([]);
        setProximasAcciones({});
        setErrorExpedientes('No fue posible recuperar los expedientes.');
        return;
      }
      const disponibles = await res.json();
      const acciones: ProximaAccionExpediente[] = await accionesRes.json();
      if (!Array.isArray(disponibles) || !Array.isArray(acciones)) {
        throw new Error('Respuesta inesperada al consultar expedientes.');
      }
      if (solicitud !== solicitudExpedientesActual.current) return;
      setExpedientes(disponibles);
      setProximasAcciones(Object.fromEntries(
        acciones.map((accion) => [accion.expediente_id, accion]),
      ));
    } catch {
      if (solicitud !== solicitudExpedientesActual.current) return;
      setExpedientes([]);
      setProximasAcciones({});
      setErrorExpedientes('No fue posible recuperar los expedientes.');
    } finally {
      if (solicitud === solicitudExpedientesActual.current) {
        setCargandoExpedientes(false);
      }
    }
  }

  async function cargarSolicitudes() {
    setCargandoSolicitudes(true);
    setErrorSolicitudes('');
    setErrorCargaSolicitudes('');

    try {
      const res = await fetch(`${API_URL}/solicitudes`);
      if (!res.ok) {
        setSolicitudes([]);
        setErrorCargaSolicitudes('No fue posible recuperar las solicitudes.');
        return;
      }
      const disponibles = await res.json();
      if (!Array.isArray(disponibles)) {
        throw new Error('Respuesta inesperada al consultar solicitudes.');
      }
      setSolicitudes(disponibles);
    } catch {
      setSolicitudes([]);
      setErrorCargaSolicitudes('No fue posible recuperar las solicitudes.');
    } finally {
      setCargandoSolicitudes(false);
    }
  }

  async function cargarDecisionesMesa() {
    try {
      const res = await fetch(`${API_URL}/decisiones`);
      if (!res.ok) {
        setDecisionesMesa([]);
        return;
      }
      const disponibles = await res.json();
      if (!Array.isArray(disponibles)) {
        throw new Error('Respuesta inesperada al consultar decisiones.');
      }
      setDecisionesMesa(disponibles);
    } catch {
      setDecisionesMesa([]);
    }
  }

  async function cargarDecisiones(solicitudId: string) {
    setCargandoDecisiones(true);
    setErrorDecisiones('');

    try {
      const res = await fetch(`${API_URL}/decisiones`);
      if (!res.ok) {
        setErrorDecisiones(await obtenerMensajeError(res));
        return;
      }

      const disponibles: DecisionAdministrativa[] = await res.json();
      setDecisiones(
        disponibles.filter(
          (decision) => decision.solicitud_intervencion_id === solicitudId,
        ),
      );
    } catch {
      setErrorDecisiones(
        'No se pudo conectar con el backend para consultar las decisiones.',
      );
    } finally {
      setCargandoDecisiones(false);
    }
  }

  async function cargarTimelineSolicitud(solicitudId: string) {
    const solicitudTimeline = ++solicitudTimelineActual.current;
    setCargandoTimelineSolicitud(true);
    setErrorTimelineSolicitud('');
    try {
      const res = await fetch(
        `${API_URL}/solicitudes/${solicitudId}/timeline`,
      );
      if (!res.ok) {
        const mensajeError = await obtenerMensajeError(res);
        if (solicitudTimeline === solicitudTimelineActual.current) {
          setErrorTimelineSolicitud(mensajeError);
          setTimelineSolicitud([]);
        }
        return;
      }
      const eventos: EventoTimelineSolicitud[] = await res.json();
      if (solicitudTimeline === solicitudTimelineActual.current) {
        setTimelineSolicitud(eventos);
      }
    } catch {
      if (solicitudTimeline === solicitudTimelineActual.current) {
        setTimelineSolicitud([]);
        setErrorTimelineSolicitud(
          'No se pudo recuperar la cronología durable de la Solicitud.',
        );
      }
    } finally {
      if (solicitudTimeline === solicitudTimelineActual.current) {
        setCargandoTimelineSolicitud(false);
      }
    }
  }

  async function abrirSolicitudes() {
    setPantalla('solicitudes');
    setMostrarFormularioSolicitud(false);
    setSolicitudSeleccionada(null);
    setTabGestionSolicitud('tramitacion');
    setInformacionAdministrativaExpandida(true);
    setMensaje('');
    await cargarSolicitudes();
  }

  async function seleccionarSolicitud(solicitud: SolicitudIntervencion) {
    setPantalla('solicitudes');
    setMostrarFormularioSolicitud(false);
    setTabGestionSolicitud('tramitacion');
    setInformacionAdministrativaExpandida(true);
    setSolicitudSeleccionada(solicitud);
    setTimelineSolicitud([]);
    setMensaje('');
    setErrorSolicitudes('');
    await Promise.all([
      cargarDecisiones(solicitud.id_solicitud),
      cargarTimelineSolicitud(solicitud.id_solicitud),
    ]);
  }

  function volverASolicitudes() {
    setSolicitudSeleccionada(null);
    setDecisiones([]);
    setTabGestionSolicitud('tramitacion');
    setInformacionAdministrativaExpandida(true);
  }

  async function abrirNuevaSolicitud() {
    setPantalla('solicitudes');
    setMostrarFormularioSolicitud(true);
    setSolicitudSeleccionada(null);
    setDecisiones([]);
    setArchivoSuna(null);
    duplicadosAdvertidos.current.clear();
    duplicadosConfirmados.current.clear();
    setAvisoDuplicadoSuna(false);
    setConflictoSuna(false);
    setDuplicadoSuna(null);
    setSolicitudProcedencia('');
    setSolicitudIdSuna('');
    setSolicitudFechaIngreso('');
    setSolicitudEstablecimiento('');
    setSolicitudSolicitante('');
    setSolicitudMotivo('');
    setSolicitudPrioridad('');
    setErrorSolicitudes('');
    setMensaje('');
    await cargarSolicitudes();
  }

  function advertirDuplicadoSuna(id: string, archivo: File, existente: SolicitudIntervencion | null) {
    duplicadosConfirmados.current.set(id, existente);
    setConflictoSuna(true);
    setDuplicadoSuna(existente);
    const clave = archivo.name;
    if (!duplicadosAdvertidos.current.has(clave)) {
      duplicadosAdvertidos.current.add(clave);
      setAvisoDuplicadoSuna(true);
    }
  }

  function consultarDuplicadoSuna() {
    if (!duplicadoSuna) return;
    if ([solicitudSolicitante, solicitudMotivo, solicitudPrioridad, solicitudEstablecimiento].some((valor) => valor.trim()) &&
        !window.confirm('¿Descartar los datos sin guardar y consultar la solicitud existente?')) return;
    protegerNavegacion(() => {
      setAvisoDuplicadoSuna(false);
      void seleccionarSolicitud(duplicadoSuna);
    });
  }

  function incorporarArchivoSuna(archivo: File) {
    setConflictoSuna(false);
    setAvisoDuplicadoSuna(false);
    setErrorSolicitudes('');
    setDuplicadoSuna(null);
    setArchivoSuna(null);
    setSolicitudIdSuna('');
    if (solicitudProcedencia !== 'SUNA') setSolicitudEstablecimiento('');
    setSolicitudProcedencia('SUNA');
    setSolicitudFechaIngreso(fechaLocalISO());
    const id = /^SUNA_([0-9]{1,20})(?: \([1-9][0-9]{0,8}\))?\.png$/.exec(archivo.name)?.[1];
    if (!id || archivo.size > 10 * 1024 * 1024 || archivo.size === 0) {
      setErrorSolicitudes('Adjuntá un PNG de hasta 10 MiB con el nombre SUNA_[ID].png.');
      return;
    }
    setSolicitudIdSuna(id);
    setArchivoSuna(archivo);
    const existente = solicitudes.find((item) =>
      item.procedencia.trim().toUpperCase() === 'SUNA' && item.id_suna?.trim() === id);
    if (existente || duplicadosConfirmados.current.has(id)) {
      advertirDuplicadoSuna(id, archivo, existente ?? duplicadosConfirmados.current.get(id) ?? null);
    }
  }

  function cancelarNuevaSolicitud() {
    setMostrarFormularioSolicitud(false);
    setErrorSolicitudes('');
  }

  async function crearSolicitud(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setGuardandoSolicitud(true);
    setErrorSolicitudes('');
    setMensaje('');

    try {
      const ejercicio = Number(fechaLocalISO().slice(0, 4));
      const patronNumeroSolicitud = new RegExp(`^SOL-${ejercicio}-(\\d{6})$`);
      const mayorCorrelativo = solicitudes.reduce((mayor, solicitud) => {
        const coincidencia = solicitud.numero_solicitud.match(patronNumeroSolicitud);
        return coincidencia
          ? Math.max(mayor, Number(coincidencia[1]))
          : mayor;
      }, 0);
      const numeroSolicitud = `SOL-${ejercicio}-${String(
        mayorCorrelativo + 1,
      ).padStart(6, '0')}`;
      const datos = {
        numero_solicitud: numeroSolicitud,
        procedencia: solicitudProcedencia,
        id_suna: solicitudIdSuna || null,
        fecha_ingreso: solicitudFechaIngreso,
        establecimiento: establecimientosSuna.find((fila) => fila.id === solicitudEstablecimiento)?.nombre_abreviado ?? '',
        establecimiento_id: solicitudEstablecimiento,
        solicitante: solicitudSolicitante,
        motivo: solicitudMotivo,
        prioridad: solicitudPrioridad,
      };
      const esSuna = solicitudProcedencia === 'SUNA';
      if (esSuna && (!archivoSuna || conflictoSuna)) return;
      const formulario = new FormData();
      if (esSuna && archivoSuna) {
        formulario.set('archivo', archivoSuna);
        formulario.set('establecimiento_id', solicitudEstablecimiento);
        for (const clave of ['numero_solicitud', 'establecimiento', 'solicitante', 'motivo', 'prioridad'] as const) {
          formulario.set(clave, datos[clave]);
        }
      }
      const res = await fetch(`${API_URL}/solicitudes${esSuna ? '/suna' : ''}`, {
        method: 'POST',
        ...(esSuna ? { body: formulario } : {
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
        }),
      });

      if (!res.ok) {
        const detalle = await obtenerMensajeError(res);
        if (esSuna && archivoSuna && res.status === 409) {
          const consulta = await fetch(`${API_URL}/solicitudes?id_suna=${encodeURIComponent(solicitudIdSuna)}&procedencia=SUNA`)
            .then(async (respuesta) => respuesta.ok ? await respuesta.json() as SolicitudIntervencion[] : [])
            .catch(() => []);
          const existente = consulta[0];
          if (existente || detalle === 'Ya existe una solicitud con ese ID SUNA.') {
            if (existente) setSolicitudes((actuales) => actuales.some((item) => item.id_solicitud === existente.id_solicitud)
              ? actuales : [...actuales, existente]);
            advertirDuplicadoSuna(solicitudIdSuna, archivoSuna, existente ?? null);
            return;
          }
        }
        setErrorSolicitudes(detalle);
        return;
      }

      const creada: SolicitudIntervencion = await res.json();
      setSolicitudes((actuales) => [...actuales, creada]);
      setSolicitudSeleccionada(creada);
      setMostrarFormularioSolicitud(false);
      await Promise.all([
        cargarDecisiones(creada.id_solicitud),
        cargarTimelineSolicitud(creada.id_solicitud),
      ]);
      setArchivoSuna(null);
      setSolicitudProcedencia('');
      setSolicitudIdSuna('');
      setSolicitudFechaIngreso('');
      setSolicitudEstablecimiento('');
      setSolicitudSolicitante('');
      setSolicitudMotivo('');
      setSolicitudPrioridad('');
      avisar(`Solicitud ${creada.numero_solicitud} registrada correctamente.`, 'ok');
    } catch {
      setErrorSolicitudes('No se pudo conectar con el backend para registrar la solicitud.');
    } finally {
      setGuardandoSolicitud(false);
    }
  }

  async function crearDecision(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!solicitudSeleccionada) return;

    if (
      decisionResultado === 'Aprobar intervención'
      && solicitudYaAprobada
    ) {
      setErrorDecisiones('La intervención ya fue aprobada.');
      return;
    }

    if (
      decisionResultado === 'Aprobar intervención'
      && !decisionFondoInterviniente
    ) {
      setErrorDecisiones(
        'Debe seleccionar el Fondo Interviniente antes de registrar una decisión aprobatoria.',
      );
      return;
    }

    if (
      decisionResultado === 'Aprobar intervención'
      && decisionFondoInterviniente === 'OTRO'
      && !decisionDescripcionFondo.trim()
    ) {
      setErrorDecisiones(
        'Debe describir el Fondo Interviniente seleccionado.',
      );
      return;
    }

    setGuardandoDecision(true);
    setErrorDecisiones('');
    setMensaje('');

    try {
      const res = await fetch(`${API_URL}/decisiones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solicitud_intervencion_id: solicitudSeleccionada.id_solicitud,
          autoridad_decisora: decisionAutoridad,
          fecha_decision: decisionFecha,
          resultado: decisionResultado,
          fundamento: decisionFundamento,
          fondo_interviniente:
            decisionResultado === 'Aprobar intervención'
              ? decisionFondoInterviniente || null
              : null,
          descripcion_fondo:
            decisionResultado === 'Aprobar intervención'
              && decisionFondoInterviniente === 'OTRO'
              ? decisionDescripcionFondo || null
              : null,
          usuario_registrante: decisionUsuarioRegistrante,
        }),
      });

      if (!res.ok) {
        setErrorDecisiones(await obtenerMensajeError(res));
        return;
      }

      const creada: DecisionAdministrativa = await res.json();
      await Promise.all([
        cargarDecisiones(solicitudSeleccionada.id_solicitud),
        cargarTimelineSolicitud(solicitudSeleccionada.id_solicitud),
      ]);
      setDecisionesMesa((actuales) => [...actuales, creada]);
      setDecisionRecienCreadaId(creada.id_decision);
      setDecisionExpedienteActiva(null);
      setDecisionAutoridad('');
      setDecisionFecha('');
      setDecisionResultado('');
      setDecisionFundamento('');
      setDecisionFondoInterviniente('');
      setDecisionDescripcionFondo('');
      avisar(
        creada.resultado === 'Aprobar intervención'
          && creada.fondo_interviniente === 'FONDO_COMPENSADOR'
          ? 'Decisión registrada correctamente. Ya puede crear un Expediente derivado.'
          : 'Decisión registrada correctamente.',
        'ok',
      );
    } catch {
      setErrorDecisiones(
        'No se pudo conectar con el backend para registrar la decisión.',
      );
    } finally {
      setGuardandoDecision(false);
    }
  }

  function mostrarFormularioExpediente(decisionId: string) {
    setDecisionExpedienteActiva(decisionId);
    setExpedienteDecisionNumeroInterno('');
    setExpedienteDecisionNumeroGdeba('');
    setContratacionesDecision([]);
    setErrorExpedienteDecision('');
  }

  function ocultarFormularioExpediente() {
    setDecisionExpedienteActiva(null);
    setErrorExpedienteDecision('');
  }

  async function crearExpedienteDesdeDecision(
    evento: React.FormEvent<HTMLFormElement>,
    decisionId: string,
  ) {
    evento.preventDefault();
    setGuardandoExpedienteDecision(true);
    setErrorExpedienteDecision('');
    setMensaje('');

    if (contratacionesDecision.length === 0 || contratacionesDecision.some((row) => !row.proveedor_id || !row.objeto.trim() || !row.importe_contratado || !row.fecha)) {
      setErrorExpedienteDecision('Agregá al menos una contratación y completá proveedor, objeto, importe y fecha.');
      setGuardandoExpedienteDecision(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/decisiones/${decisionId}/expedientes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero_interno: expedienteDecisionNumeroInterno,
          numero_gdeba: expedienteDecisionNumeroGdeba || null,
          ejercicio: ejercicioDecision,
          contrataciones: contratacionesDecision,
        }),
      });

      if (!res.ok) {
        setErrorExpedienteDecision(await obtenerMensajeError(res));
        return;
      }

      const creado: Expediente = await res.json();
      setDecisionExpedienteActiva(null);
      setExpedienteDecisionNumeroInterno('');
      setExpedienteDecisionNumeroGdeba('');
      await cargarDetalle(creado);
      avisar(`Expediente ${creado.numero_interno} creado correctamente.`, 'ok');
    } catch {
      setErrorExpedienteDecision(
        'No se pudo conectar con el backend para crear el expediente.',
      );
    } finally {
      setGuardandoExpedienteDecision(false);
    }
  }

  async function cargarDisposicionEmitida(expediente: Expediente, solicitud: number) {
    setErrorDisposicionEmitida('');
    setCargandoDisposicionEmitida(true);
    try {
      const emitidas = await listarDisposicionesEmitidas(expediente.id);
      if (solicitud !== solicitudDetalleActual.current) return;
      setDisposicionesEmitidas(emitidas);
      setDisposicionEmitidaDetalle((actual) => (
        emitidas.find((item) => item.id_disposicion === actual?.id_disposicion)
        ?? (emitidas.length === 1 ? emitidas[0] : null)
      ));
    } catch (error) {
      if (solicitud === solicitudDetalleActual.current) {
        setErrorDisposicionEmitida(error instanceof ApiError ? error.message : 'No se pudo consultar las disposiciones emitidas.');
      }
    } finally {
      if (solicitud === solicitudDetalleActual.current) setCargandoDisposicionEmitida(false);
    }
  }

  function volverAMesa() {
    protegerNavegacion(() => {
      expedienteDetalleActual.current = null;
      solicitudDetalleActual.current++;
      setRetornoMesa(false);
      setMensaje('');
      setPantalla('inicio');
    });
  }

  function abrirDesdeMesa(referencia: ReferenciaMesa, historial = false) {
    protegerNavegacion(() => { void recuperarDestinoMesa(referencia, historial); });
  }

  async function recuperarDestinoMesa(referencia: ReferenciaMesa, historial: boolean) {
    const consulta = ++navegacionMesa.current;
    const coleccion = referencia.tipo === 'solicitud' ? 'solicitudes' : 'expedientes';
    setMensaje('');
    try {
      const res = await fetch(`${API_URL}/${coleccion}/${encodeURIComponent(referencia.id)}`);
      if (!res.ok) throw new Error();
      const registro = await res.json();
      if (consulta !== navegacionMesa.current) return;
      posicionMesa.current = window.scrollY;
      setRetornoMesa(true);
      if (referencia.tipo === 'solicitud') {
        void seleccionarSolicitud(registro as SolicitudIntervencion);
        if (historial) setTabGestionSolicitud('historial');
        else desplazarABloque('solicitud-decision-administrativa');
        return;
      }
      const accion = referencia.destino;
      const tab = historial ? 'historial' : accion
        ? destinoProximaAccion(accion.codigo, accion.documento_op_id, accion.circuito_legacy).tab : 'workflow';
      await abrirExpedienteDetalle(registro as Expediente, tab);
      if (expedienteDetalleActual.current !== referencia.id || !accion || historial) return;
      abrirDestinoAccion(accion);
    } catch {
      if (consulta === navegacionMesa.current) avisar('No se pudo abrir el trámite desde la Mesa de Control.', 'error');
    }
  }

  async function cargarDetalle(expediente: Expediente, contextual = false) {
    let carga: Promise<void> | undefined;
    protegerNavegacion(() => {
      carga = (async () => {
        await abrirExpedienteDetalle(expediente);
        if (contextual) await continuarExpediente(expediente.id);
      })();
    });
    await carga;
  }

  async function abrirExpedienteDetalle(expediente: Expediente, destino?: TabDetalle) {
    setErrorDescargaDisposicion('');
    ++consultaContinuidad.current;
    retornoDetalleModal.current = null;
    expedienteDetalleActual.current = expediente.id;
    setPantalla('detalle');
    setTabDetalle(destino ?? 'workflow');
    setDetalleDisposicion(null);
    setOrigenRelacionado(null);
    setContratacionDetalle(null);
    setDocumentoDetalle(null);
    setDestinoDocumentoOP(null);
    setDocumentosVisitados([]);
    setIncorporacion(null);
    setMostrarAnalisis(false);
    setDocumentos([]);
    setContrataciones([]);
    setTimeline([]);
    retornoHistorial.current = null;
    setMensajeFirma(null);
    setMensaje('');
    setAnalisis(null);
    setErrorAnalisis('');
    setCargandoAnalisis(false);
    setSolicitudOrigenExpediente(null);
    setDecisionOrigenExpediente(null);
    setDisposicionEmitidaDetalle(null);
    setDisposicionesEmitidas([]);
    setInvalidacionesOP({});
    setArchivoOP(null);
    setArchivoDoc(null);
    setContratacionOPSeleccionada('');
    setEdicionNumeros(null);
    setValidacion(null);
    setConsultaControles('CONSULTANDO');
    setMostrarChecklistFisico(false);
    setChecklistFisico(checklistFisicoVacio);
    setMotivoObservacion('');
    await actualizarDatosDetalle(expediente);
  }

  async function actualizarDatosDetalle(expediente: Expediente) {
    if (expedienteDetalleActual.current !== expediente.id) return;
    const solicitudDetalle = ++solicitudDetalleActual.current;
    const solicitudValidacion = ++solicitudValidacionActual.current;
    const solicitudAnalisis = ++solicitudAnalisisActual.current;
    const accionExpediente = proximasAcciones[expediente.id];
    const esLegacy = accionExpediente?.circuito_legacy ?? (
      ['DISPOSICION_EMITIDA', 'FIRMADO'].includes(expediente.estado)
      || (
        expediente.estado === 'ARCHIVADO'
        && !expediente.fecha_cierre
        && !expediente.fecha_desistimiento
      )
    );
    setSeleccionado(expediente);
    setRevisionDetalle((revision) => revision + 1);
    setErrorCargaDetalle('');
    setValidacionAdministrativa(null);
    setConsultaValidacion('CONSULTANDO');

    const fetchSinBloquearDetalle = async (url: string, init?: RequestInit) => {
      try {
        return await fetch(url, init);
      } catch {
        return null;
      }
    };
    const contratacionesPromise = listarContrataciones(expediente.id)
      .then((contratacionesCargadas) => ({
        ok: true as const,
        contrataciones: contratacionesCargadas,
      }))
      .catch(() => ({ ok: false as const, contrataciones: [] }));
    const documentosPromise = fetchSinBloquearDetalle(`${API_URL}/expedientes/${expediente.id}/documentos`)
      .then(async (res): Promise<Documento[] | null> => res?.ok ? res.json().catch(() => null) : null);
    const disposicionEmitidaPromise = cargarDisposicionEmitida(expediente, solicitudDetalle);

    const [
      documentosCargados,
      timelineRes,
      validacionAdministrativaRes,
      solicitudOrigenRes,
      decisionOrigenRes,
      contratacionesRes,
    ] = await Promise.all([
      documentosPromise,
      fetchSinBloquearDetalle(`${API_URL}/expedientes/${expediente.id}/timeline`),
      esLegacy
        ? Promise.resolve(null)
        : fetchSinBloquearDetalle(
            `${API_URL}/expedientes/${expediente.id}/validacion-administrativa`,
            { cache: 'no-store' },
          ),
      expediente.solicitud_intervencion_id
        ? fetchSinBloquearDetalle(`${API_URL}/solicitudes/${expediente.solicitud_intervencion_id}`)
        : Promise.resolve(null),
      expediente.decision_administrativa_id
        ? fetchSinBloquearDetalle(`${API_URL}/decisiones/${expediente.decision_administrativa_id}`)
        : Promise.resolve(null),
      contratacionesPromise,
    ]);

    if (solicitudDetalle !== solicitudDetalleActual.current) return;

    const timelineCargado = timelineRes?.ok
      ? await timelineRes.json().catch(() => [])
      : [];
    let validacionAdministrativaCargada: ValidacionAdministrativa | null = null;
    let validacionLeida = false;
    if (validacionAdministrativaRes?.ok) {
      try {
        validacionAdministrativaCargada = await validacionAdministrativaRes.json();
        validacionLeida = true;
      } catch { /* Una respuesta ilegible no acredita vigencia. */ }
    }
    if (solicitudDetalle !== solicitudDetalleActual.current) return;
    if (documentosCargados) setDocumentos(documentosCargados);
    if (contratacionesRes.ok) setContrataciones(contratacionesRes.contrataciones);
    if (timelineRes?.ok) setTimeline(timelineCargado);
    const estadoConsulta = resolverConsultaValidacion({
      solicitud: solicitudValidacion, actual: solicitudValidacionActual.current,
      expedienteId: expediente.id, ok: validacionLeida, validacion: validacionAdministrativaCargada,
    });
    if (estadoConsulta !== null) {
      setConsultaValidacion(estadoConsulta);
      setValidacionAdministrativa(estadoConsulta === 'VIGENTE' ? validacionAdministrativaCargada : null);
    }
    const erroresCarga: string[] = [];
    if (!documentosCargados) erroresCarga.push('No se pudo actualizar la lista de documentos.');
    if (!timelineRes?.ok) erroresCarga.push('No se pudo actualizar el historial del expediente.');
    if (!contratacionesRes.ok) erroresCarga.push('No se pudo recuperar la lista contractual.');
    if (!esLegacy && estadoConsulta === 'ERROR') {
      erroresCarga.push('No se pudo verificar la validación administrativa vigente.');
    }
    setErrorCargaDetalle(erroresCarga.join(' '));
    if (solicitudDetalle !== solicitudDetalleActual.current) return;

    if (
      Array.isArray(documentosCargados)
      && !esLegacy
      && documentosCargados.some((documento: Documento) => documento.tipo === 'OP')
    ) {
      setCargandoAnalisis(true);
      try {
        const analisisRes = await fetch(
          `${API_URL}/expedientes/${expediente.id}/analisis-op`,
        );
        if (analisisRes.ok) {
          const analisisRecuperado = await analisisRes.json();
          if (solicitudAnalisis === solicitudAnalisisActual.current) {
            setAnalisis(analisisRecuperado);
          }
        } else if (analisisRes.status !== 404) {
          const error = await obtenerMensajeError(analisisRes);
          if (solicitudAnalisis === solicitudAnalisisActual.current) {
            setErrorAnalisis(error);
          }
        }
      } catch {
        if (solicitudAnalisis === solicitudAnalisisActual.current) {
          setErrorAnalisis(
            'No fue posible recuperar el análisis vigente de la Liquidación de Pago.',
          );
        }
      } finally {
        if (solicitudAnalisis === solicitudAnalisisActual.current) {
          setCargandoAnalisis(false);
        }
      }
    }

    if (solicitudDetalle !== solicitudDetalleActual.current) return;
    if (solicitudOrigenRes?.ok) {
      const origen = await solicitudOrigenRes.json().catch(() => null);
      if (solicitudDetalle === solicitudDetalleActual.current) setSolicitudOrigenExpediente(origen);
    }
    if (solicitudDetalle !== solicitudDetalleActual.current) return;

    if (decisionOrigenRes?.ok) {
      const origen = await decisionOrigenRes.json().catch(() => null);
      if (solicitudDetalle === solicitudDetalleActual.current) setDecisionOrigenExpediente(origen);
    }
    if (solicitudDetalle !== solicitudDetalleActual.current) return;

    await disposicionEmitidaPromise;
  }

  async function abrirSolicitudOrigen() {
    if (!solicitudOrigenExpediente) return;

    setPantalla('solicitudes');
    setMensaje('');
    await cargarSolicitudes();
    await seleccionarSolicitud(solicitudOrigenExpediente);
  }

  const puedeEditarNumeros = seleccionado?.estado === 'BORRADOR'
    && ['ADMINISTRADOR', 'SECRETARIO_TECNICO'].includes(usuarioSesion?.rol || '');

  function abrirEdicionNumeros() {
    if (!seleccionado || !puedeEditarNumeros) return;
    setErrorNumeros('');
    setEdicionNumeros({ interno: seleccionado.numero_interno, gdeba: seleccionado.numero_gdeba || '', ejercicio: seleccionado.ejercicio ?? undefined });
  }

  async function guardarNumeros() {
    if (!seleccionado || !edicionNumeros || !puedeEditarNumeros || guardandoNumeros) return;
    setGuardandoNumeros(true);
    setErrorNumeros('');
    try {
      const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/datos-administrativos`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero_interno: edicionNumeros.interno, numero_gdeba: edicionNumeros.gdeba, ejercicio: edicionNumeros.ejercicio }),
      });
      if (!res.ok) {
        const { detail } = await res.json();
        setErrorNumeros(typeof detail === 'string' ? detail : detail?.[0]?.msg || 'No se pudieron guardar los números.');
        return;
      }
      if (expedienteDetalleActual.current === seleccionado.id) setEdicionNumeros(null);
    } catch {
      setErrorNumeros('No se pudo confirmar el guardado. Verificá la conexión.');
    } finally {
      setGuardandoNumeros(false);
    }
  }

  async function refrescarDetalleActual() {
    const expedienteId = seleccionado?.id;
    if (!expedienteId || expedienteDetalleActual.current !== expedienteId) return;
    const solicitud = ++solicitudRefrescoDetalleActual.current;
    const sigueVigente = () => respuestaDetalleVigente(
      expedienteId, solicitud, expedienteDetalleActual.current, solicitudRefrescoDetalleActual.current,
    );
    ++solicitudDetalleActual.current;
    ++solicitudValidacionActual.current;
    setConsultaValidacion('CONSULTANDO');
    try {
      const res = await fetch(`${API_URL}/expedientes/${expedienteId}`);
      if (!sigueVigente()) return;
      if (!res.ok) {
        setConsultaValidacion('ERROR');
        return;
      }
      const exp: Expediente = await res.json();
      if (sigueVigente() && exp.id === expedienteId) await actualizarDatosDetalle(exp);
    } catch {
      if (sigueVigente()) {
        setConsultaValidacion('ERROR');
        setErrorExpedientes('No se pudo sincronizar el expediente con el backend.');
      }
    }
  }

  async function crearExpediente() {
    avisar('', 'info');
    if (contratacionesAlta.length === 0 || contratacionesAlta.some((row) => !row.proveedor_id || !row.objeto.trim() || !row.importe_contratado || !row.fecha)) {
      avisar('Agregá al menos una contratación y completá proveedor, objeto, importe y fecha.', 'error');
      return;
    }
    const res = await fetch(`${API_URL}/expedientes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ numero_interno: numeroInterno, numero_gdeba: numeroGdeba || null, id_suna: idSuna, ejercicio: ejercicioAlta, establecimiento, establecimiento_ids: establecimientoIds, objeto, contrataciones: contratacionesAlta }),
    });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }

    const creado = await res.json();
    setContratacionesAlta([]);
    setEstablecimientoIds([]);
    await cargarDetalle(creado);
    avisar(`Expediente ${creado.numero_interno} creado correctamente.`, 'ok');
  }

  async function subirOP() {
    if (subiendoOP || !permiteIncorporacion || !validacionAdministrativaCompleta) return;
    if (!seleccionado || !archivoOP) {
      avisar('Seleccioná un archivo PDF de Liquidación de Pago.', 'error');
      return;
    }

    const contratosVigentes = contrataciones.filter((contratacion) => contratacion.estado === 'VIGENTE');
    if (contrataciones.length > 0 && !contratosVigentes.some(({ id }) => id === contratacionOPSeleccionada)) {
      avisar('Seleccioná la contratación a la que corresponde esta liquidación.', 'error');
      return;
    }
    if (contrataciones.length > 0 && contratosVigentes.length === 0) {
      avisar('No hay contrataciones vigentes para asociar nuevas liquidaciones.', 'error');
      return;
    }
    if (contrataciones.length === 0) {
      avisar('Registrá primero la regularización contractual antes de incorporar una nueva liquidación.', 'error');
      return;
    }

    const form = new FormData();
    form.append('file', archivoOP);
    form.append('contratacion_id', contratacionOPSeleccionada);

    ++solicitudValidacionActual.current;
    setConsultaValidacion('CONSULTANDO');
    setSubiendoOP(true);
    let res: Response;
    try {
      res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/documentos/op`, { method: 'POST', body: form });
    } catch {
      if (expedienteDetalleActual.current === seleccionado.id) {
        ++solicitudValidacionActual.current;
        setConsultaValidacion('ERROR');
      }
      avisar('No se pudo confirmar la carga de la liquidación. Volvé a consultar el expediente.', 'error');
      return;
    } finally {
      setSubiendoOP(false);
    }

    if (expedienteDetalleActual.current !== seleccionado.id) return;
    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      // No hubo evento de mutación. Restablecer la consulta bloqueada al iniciar la carga.
      await refrescarDetalleActual();
      return;
    }

    setArchivoOP(null);
    if (inputArchivoOP.current) inputArchivoOP.current.value = '';
    setContratacionOPSeleccionada(seleccionarContratoOP(contratosVigentes, ''));
    const incorporada: Documento | null = await res.json().catch(() => null);
    if (expedienteDetalleActual.current !== seleccionado.id) return;
    if (!incorporada?.id) {
      avisar('La carga respondió correctamente, pero no se pudo identificar el documento para abrirlo.', 'error');
      cerrarIncorporacion('op');
      await refrescarDetalleActual();
      return;
    }
    setIncorporacion(null);
    setDocumentos((actuales) => actuales.some(({ id }) => id === incorporada.id) ? actuales : [...actuales, incorporada]);
    abrirDetalleDocumento(incorporada.id, 'analisis');
    avisar('Liquidación de Pago cargada. Revalidá el expediente antes de emitir una disposición.', 'ok');
  }

  async function subirDocumento() {
    if (subiendoDoc || !permiteIncorporacion) return;
    if (!seleccionado || !archivoDoc) {
      avisar('Seleccioná un documento.', 'error');
      return;
    }

    const form = new FormData();
    form.append('tipo', tipoDoc);
    form.append('file', archivoDoc);

    const id = seleccionado.id;
    setSubiendoDoc(true);
    try {
      const res = await fetch(`${API_URL}/expedientes/${id}/documentos/upload`, { method: 'POST', body: form });
      if (expedienteDetalleActual.current !== id) return;
      if (!res.ok) {
        const error = await obtenerMensajeError(res);
        if (expedienteDetalleActual.current === id) avisar(error, 'error');
        return;
      }
      setArchivoDoc(null);
      if (inputArchivoDoc.current) inputArchivoDoc.current.value = '';
      cerrarIncorporacion('documento');
      avisar('Documento cargado correctamente.', 'ok');
    } catch {
      if (expedienteDetalleActual.current === id) avisar('No se pudo confirmar la carga del documento.', 'error');
    } finally {
      setSubiendoDoc(false);
    }
  }

  async function invalidarOrdenPago(documentoId: string) {
    const borrador = invalidacionesOP[documentoId];
    if (invalidandoOP.current.has(documentoId)) return;
    if (!seleccionado || !borrador?.motivo.trim() || !borrador.confirmado) {
      avisar('Ingresá el motivo y confirmá expresamente la invalidación.', 'error');
      return;
    }
    invalidandoOP.current.add(documentoId);
    try {
      await invalidarOP(documentoId, borrador.motivo.trim());
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      setInvalidacionesOP((actuales) => ({ ...actuales, [documentoId]: undefined }));
      avisar('La liquidación quedó invalidada y se conserva en el historial.', 'ok');
    } catch (error) {
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      avisar(error instanceof Error ? error.message : 'No fue posible invalidar la liquidación.', 'error');
    } finally {
      invalidandoOP.current.delete(documentoId);
    }
  }

  async function prepararInvalidacionOP(documentoId: string) {
    if (!seleccionado) return;
    try {
      const disposicion = await obtenerDisposicionOP(seleccionado.id, documentoId);
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      if (disposicion) {
        avisar('La liquidación tiene una Disposición emitida o formalizada. Requiere un procedimiento administrativo específico y no admite invalidación ordinaria.', 'error');
        return;
      }
      setInvalidacionesOP((actuales) => actuales[documentoId] ? actuales : { ...actuales, [documentoId]: { motivo: '', confirmado: false } });
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'No fue posible comprobar si la liquidación tiene Disposición.', 'error');
    }
  }

  async function analizarOP() {
    if (!seleccionado || expedienteTerminal || !puedeOperarDocumentos) return;
    setErrorAnalisis('');
    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/analizar-op`, { method: 'POST' });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }

    const data = await res.json();
    if (expedienteDetalleActual.current !== seleccionado.id) return;
    setAnalisis(data);

    if (data.modo === 'EXTRACCION_FALLIDA') {
      avisar(
        'La Liquidación de Pago fue incorporada al expediente, pero no fue posible '
          + 'extraer la información necesaria para generar la disposición.',
        'error',
      );
      return;
    }

    avisar(data.op_detectada ? 'Liquidación de Pago analizada correctamente.' : 'No se encontró una Liquidación de Pago cargada para analizar.', data.op_detectada ? 'ok' : 'error');
  }

  async function consultarValidacion() {
    if (!seleccionado) return;
    const expedienteId = seleccionado.id;
    const consulta = ++solicitudControlesActual.current;
    const vigente = () => expedienteDetalleActual.current === expedienteId && solicitudControlesActual.current === consulta;
    setConsultaControles('CONSULTANDO');
    try {
      const res = await fetch(`${API_URL}/expedientes/${expedienteId}/validacion`);
      if (!vigente()) return;
      if (!res.ok) {
        const mensajeError = await obtenerMensajeError(res);
        if (vigente()) {
          setValidacion(null);
          setConsultaControles('ERROR');
          avisar(mensajeError, 'error');
        }
        return;
      }
      const controles: Validacion = await res.json();
      if (controles.expediente_id !== expedienteId) throw new Error('Respuesta de otro expediente.');
      if (vigente()) {
        setValidacion(controles);
        setConsultaControles('LISTA');
      }
    } catch {
      if (vigente()) {
        setValidacion(null);
        setConsultaControles('ERROR');
        avisar('No se pudieron consultar los controles administrativos.', 'error');
      }
    }
  }

  async function cargarChecklistFisico() {
    if (!seleccionado || expedienteTerminal || !puedeOperarDocumentos) return;
    const id = seleccionado.id;
    try {
      const res = await fetch(`${API_URL}/expedientes/${id}/checklist-fisico`);
      if (!res.ok) throw new Error(await obtenerMensajeError(res));
      const datos: ChecklistFisico | null = await res.json();
      if (expedienteDetalleActual.current !== id) return;
      setChecklistFisico(datos ?? checklistFisicoVacio);
      setMensaje('');
      setMostrarChecklistFisico(true);
    } catch (error) {
      if (expedienteDetalleActual.current === id) avisar(error instanceof Error ? error.message : 'No se pudo consultar el checklist físico.', 'error');
    }
  }

  async function guardarChecklistFisico() {
    if (!seleccionado || expedienteTerminal || !puedeOperarDocumentos || guardandoChecklist) return;
    const id = seleccionado.id;
    setGuardandoChecklist(true);
    try {
      const res = await fetch(`${API_URL}/expedientes/${id}/checklist-fisico`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...checklistFisico, usuario: decisionUsuarioRegistrante }),
      });
      if (!res.ok) throw new Error(await obtenerMensajeError(res));
      const data = await res.json();
      if (expedienteDetalleActual.current !== id) return;
      setChecklistFisico(data);
      setMostrarChecklistFisico(false);
      avisar('Checklist físico registrado. Consultá si corresponde revalidar el expediente.', 'ok');
      await consultarValidacion();
    } catch (error) {
      if (expedienteDetalleActual.current === id) avisar(error instanceof Error ? error.message : 'No se pudo guardar el checklist físico.', 'error');
    } finally {
      setGuardandoChecklist(false);
    }
  }

  async function validarExpediente() {
    if (!seleccionado || expedienteTerminal || !responsableOP) return;
    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/validar`, { method: 'POST' }).catch(() => null);
    if (!res) {
      avisar('No se pudo confirmar la validación. Volvé a consultar el expediente.', 'error');
      return;
    }
    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      await consultarValidacion();
      return;
    }

    if (expedienteDetalleActual.current !== seleccionado.id) return;
    avisar('Expediente validado correctamente.', 'ok');
    void continuarExpediente(seleccionado.id);
  }

  async function validarConObservaciones() {
    if (!seleccionado || expedienteTerminal || !responsableOP) return;

    if (motivoObservacion.trim().length < 10) {
      avisar('Ingresá un motivo administrativo de al menos 10 caracteres.', 'error');
      return;
    }

    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/validar-con-observaciones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: motivoObservacion, usuario: decisionUsuarioRegistrante }),
    }).catch(() => null);
    if (!res) {
      avisar('No se pudo confirmar la validación. Volvé a consultar el expediente.', 'error');
      return;
    }
    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      await consultarValidacion();
      return;
    }

    if (expedienteDetalleActual.current !== seleccionado.id) return;
    setMotivoObservacion('');
    avisar('Expediente validado con observaciones. La decisión quedó registrada en historial.', 'ok');
    void continuarExpediente(seleccionado.id);
  }

  async function descargarDisposicionEmitida(dispone = disposicionEmitidaDetalle) {
    setErrorDescargaDisposicion('');
    if (!dispone?.ruta_docx?.trim()) {
      setErrorDescargaDisposicion('La Disposición emitida no posee un archivo disponible para descargar.');
      return;
    }
    try {
      await descargarArchivoDisposicion(dispone.id_disposicion, dispone.numero_disposicion);
    } catch (error) {
      if (expedienteDetalleActual.current === dispone.expediente_id) {
        setErrorDescargaDisposicion(error instanceof Error ? error.message : 'No se pudo descargar la disposición.');
      }
    }
  }

  async function registrarFirma() {
    if (firmaEnCurso.current || registrandoFirma) return;
    if (!seleccionado || !fechaFirma || !disposicionEmitidaDetalle) {
      setMensajeFirma({
        texto: 'No se puede registrar la formalización: falta la fecha o la Disposición emitida.',
        tipo: 'error',
      });
      return;
    }
    if (!window.confirm(
      `Confirme que la Disposición N.º ${disposicionEmitidaDetalle.numero_disposicion} fue incorporada al expediente papel y firmada. SIGD-ST registrará esta constancia administrativa.`,
    )) return;

    firmaEnCurso.current = true;
    setRegistrandoFirma(true);
    setMensajeFirma(null);
    try {
      const formalizada = await formalizarDisposicion(
        disposicionEmitidaDetalle.id_disposicion,
        fechaFirma,
      );
      setDisposicionEmitidaDetalle(formalizada);
      setDisposicionesEmitidas((actuales) => actuales.map((item) => (
        item.id_disposicion === formalizada.id_disposicion ? formalizada : item
      )));
      setFechaFirma('');
      setMensajeFirma({
        texto: `Formalización de la Disposición ${formalizada.numero_disposicion} registrada correctamente. El estado, los indicadores económicos y el historial se actualizarán automáticamente.`,
        tipo: 'ok',
      });
    } catch (error) {
      setMensajeFirma({
        texto: error instanceof Error
          ? error.message
          : 'No se pudo registrar la formalización de la Disposición.',
        tipo: 'error',
      });
    } finally {
      firmaEnCurso.current = false;
      setRegistrandoFirma(false);
    }
  }

  async function registrarArchivo() {
    if (!seleccionado || !fechaArchivo) {
      avisar('Debe indicar la fecha de archivo.', 'error');
      return;
    }
    if (!window.confirm('¿Confirma que el expediente pasó al archivo institucional?')) return;

    setRegistrandoArchivo(true);
    try {
      const res = await fetch(
        `${API_URL}/expedientes/${seleccionado.id}/registrar-archivo`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fecha_archivo: fechaArchivo }),
        },
      );
      if (!res.ok) {
        avisar(await obtenerMensajeError(res), 'error');
        return;
      }
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      setFechaArchivo('');
      avisar('Expediente archivado correctamente.', 'ok');
    } catch {
      avisar('No se pudo conectar con el backend para archivar el expediente.', 'error');
    } finally {
      setRegistrandoArchivo(false);
    }
  }

  async function consultarArchivo(doc: Documento, modo: 'vista' | 'descarga') {
    if (seleccionado?.id !== doc.expediente_id) return;
    try {
      await consultarArchivoDocumento(doc.expediente_id, doc.id, doc.nombre_archivo, modo);
    } catch (error) {
      if (expedienteDetalleActual.current === doc.expediente_id) {
        avisar(error instanceof Error ? error.message : 'No fue posible consultar el archivo.', 'error');
      }
    }
  }

  useEffect(() => {
    cargarCatalogosIntervencion();
  }, []);

  useEffect(() => {
    navegacionMesa.current++;
    if (pantalla !== 'detalle') ++consultaContinuidad.current;
    if (pantalla === 'inicio' || listasInicializadas.current) return;
    listasInicializadas.current = true;
    void cargarExpedientes();
    if (pantalla !== 'solicitudes') void cargarSolicitudes();
    void cargarDecisionesMesa();
  }, [pantalla]);

  useEffect(() => {
    return suscribirRefrescoPorMutacion({
      target: window,
      obtenerExpedienteSeleccionado: () => expedienteDetalleActual.current,
      refrescarLista: () => { if (listasInicializadas.current) void cargarExpedientes(); },
      refrescarDetalle: refrescarDetalleActual,
    });
  }, [seleccionado?.id]);

  useEffect(() => {
  }, [seleccionado?.id]);

  const diag = diagnosticoIA(analisis);
  const comparacion = comparacionDocumental(analisis);
  const confiabilidad = confiabilidadIA(analisis);
  const tieneOP = documentos.some((documento) => documento.tipo === 'OP');
  const documentosOP = documentos.filter((documento) => documento.tipo === 'OP');
  const opConExtraccionFallida = analisis?.modo === 'EXTRACCION_FALLIDA';
  const opConBloqueoDeterministico = Boolean(analisis?.bloqueos_deterministicos?.length);
  const validacionesAnalisisVisibles = opConBloqueoDeterministico
    ? [
      ...(analisis?.validaciones ?? []).filter((validacion) => !/^(?:Prioridad de revisión:|Riesgo administrativo:|Acción sugerida:|Recomendación IA:)/i.test(validacion)),
      'Bloqueo determinístico vigente: no continuar hasta resolverlo.',
    ]
    : analisis?.validaciones ?? [];
  const opAnalizadaCorrectamente = Boolean(
    analisis?.op_detectada && analisis.modo !== 'EXTRACCION_FALLIDA',
  );
  const expedienteArchivadoLegacy = Boolean(
    seleccionado?.estado === 'ARCHIVADO'
      && !seleccionado.fecha_cierre
      && !seleccionado.fecha_desistimiento,
  );
  const proximaAccionSeleccionada = seleccionado
    ? proximasAcciones[seleccionado.id]
    : null;
  const circuitoLegacy = Boolean(
    proximaAccionSeleccionada?.circuito_legacy
      ?? (seleccionado && (
        ['DISPOSICION_EMITIDA', 'FIRMADO'].includes(seleccionado.estado)
        || expedienteArchivadoLegacy
      )),
  );
  const disposicionEmitida = Boolean(
    disposicionesEmitidas.length > 0
      || timeline.some((evento) => evento.tipo === 'DISPOSICION_EMITIDA'),
  );
  const expedienteFirmado = seleccionado?.estado === 'FIRMADO';
  const expedienteArchivado = seleccionado?.estado === 'ARCHIVADO';
  const expedienteTerminal = ['CERRADO', 'DESISTIDO', 'ARCHIVADO'].includes(
    seleccionado?.estado || '',
  );
  const permiteIncorporacion = puedeIncorporarDocumentos(expedienteTerminal, circuitoLegacy, usuarioSesion?.rol);
  const puedeOperarDocumentos = usuarioSesion?.rol === 'ADMINISTRADOR' || usuarioSesion?.rol === 'SECRETARIO_TECNICO'
    || usuarioSesion?.rol === 'OPERADOR';
  const contratosElegiblesOP = contrataciones.filter((item) => item.estado === 'VIGENTE');
  const firmaPendiente = disposicionesEmitidas.some(
    (disposicion) => disposicion.estado_formalizacion !== 'FORMALIZADA',
  );
  const validacionAdministrativaCompleta = !subiendoOP && consultaValidacion === 'VIGENTE'
    && Boolean(seleccionado && validacionAdministrativa?.expediente_id === seleccionado.id);
  const evidenciaAdministrativa = evidenciaValidacion(timeline);
  const estadoAdministrativoVista = estadoValidacionVista({
    expediente: seleccionado?.estado || '',
    consulta: subiendoOP ? 'CONSULTANDO' : consultaValidacion,
    controles: consultaControles === 'LISTA' ? validacion?.controles : undefined,
    historicoRegistrado: Boolean(evidenciaAdministrativa.registro),
    terminal: expedienteTerminal,
  });
  const registroAdministrativoVista = validacionAdministrativaCompleta && validacionAdministrativa ? {
    fecha: validacionAdministrativa.fecha_validacion,
    usuario: validacionAdministrativa.usuario,
    motivo: validacionAdministrativa.motivo_observacion,
  } : evidenciaAdministrativa.registro ? {
    fecha: evidenciaAdministrativa.registro.fecha_hora,
    usuario: evidenciaAdministrativa.registro.usuario,
  } : undefined;
  const opsVigentes = documentosOP.filter((documento) => documento.estado_op !== 'INVALIDADA');
  const disposicionesPorDocumento = new Map(
    disposicionesEmitidas.map((disposicion) => [disposicion.documento_op_id, disposicion]),
  );
  const responsableOP = ['ADMINISTRADOR', 'SECRETARIO_TECNICO'].includes(usuarioSesion?.rol || '');
  function contextoOperativoOP(doc: (typeof documentosOP)[number]) {
    const contrato = contrataciones.find((item) => item.id === doc.contratacion_id);
    const cuitIncompatible = Boolean(doc.cuit_op && contrato
      && doc.cuit_op.replace(/\D/g, '') !== contrato.proveedor_cuit.replace(/\D/g, ''));
    const estadoOP = doc.estado_op === 'VIGENTE' && !doc.numero_op
      ? 'PENDIENTE_IDENTIFICACION' : doc.estado_op;
    return { cuitIncompatible, estadoOP, acto: disposicionesPorDocumento.get(doc.id) };
  }
  const etapasOPCompletas = opsVigentes.length > 0 && opsVigentes.every((documento) => (
    documento.estado_op === 'VIGENTE'
    && Boolean(documento.numero_op)
    && Boolean(documento.contratacion_id || seleccionado?.tipo_tramite !== 'FONDO_COMPENSADOR')
    && Boolean(documento.cuit_op)
    && documento.importe_bruto_op !== null
    && documento.importe_bruto_op !== undefined
  ));
  const etapaDisposicionCompleta = opsVigentes.length > 0
    ? opsVigentes.every((documento) => disposicionesPorDocumento.has(documento.id))
    : timeline.some((evento) => evento.tipo === 'DISPOSICION_EMITIDA');
  const etapaFormalizacionCompleta = etapaDisposicionCompleta
    && (opsVigentes.length > 0 ? opsVigentes.every((documento) => (
      disposicionesPorDocumento.get(documento.id)?.estado_formalizacion === 'FORMALIZADA'
    )) : timeline.some((evento) => evento.tipo === 'DISPOSICION_FORMALIZADA'));
  const fondoIntervinienteExpediente = decisionOrigenExpediente?.fondo_interviniente
    || (seleccionado?.tipo_tramite === 'FONDO_COMPENSADOR' ? 'FONDO_COMPENSADOR' : null);
  const expedienteDeOrigenManual = Boolean(
    seleccionado && !seleccionado.solicitud_intervencion_id,
  );

  const controlesPreparacionAdministrativa = [
    {
      texto: 'Número GDEBA informado.',
      accion: 'Informar Número GDEBA si está disponible.',
      completo: Boolean(seleccionado?.numero_gdeba),
      obligatorio: false,
    },
    {
      texto: 'Objeto del Expediente informado.',
      accion: 'Completar Objeto del Expediente.',
      completo: Boolean(seleccionado?.objeto),
      obligatorio: true,
    },
    {
      texto: 'Establecimiento informado.',
      accion: 'Informar Establecimiento.',
      completo: Boolean(seleccionado?.establecimiento),
      obligatorio: true,
    },
    ...(!seleccionado?.solicitud_intervencion_id ? [{
      texto: 'ID SUNA informado para la referencia documental.',
      accion: 'Informar el ID SUNA verificado.',
      completo: Boolean(seleccionado?.id_suna),
      obligatorio: seleccionado?.tipo_tramite === 'FONDO_COMPENSADOR',
    }] : []),
    ...(seleccionado?.tipo_tramite === 'FONDO_COMPENSADOR' ? [{
      texto: 'Contratación vigente asociada a cada liquidación.',
      accion: 'Completar la contratación y vincular cada liquidación.',
      completo: contrataciones.some((contratacion) => contratacion.estado === 'VIGENTE'),
      obligatorio: true,
    }] : []),
    ...(seleccionado?.solicitud_intervencion_id ? [{
      texto: 'Solicitud de Intervención asociada.',
      accion: 'Asociar Solicitud de Intervención.',
      completo: Boolean(solicitudOrigenExpediente),
      obligatorio: true,
    }] : []),
    ...(seleccionado?.solicitud_intervencion_id ? [{
      texto: 'Decisión sobre la Intervención registrada.',
      accion: 'Registrar Decisión sobre la Intervención.',
      completo: Boolean(decisionOrigenExpediente),
      obligatorio: true,
    }] : []),
    {
      texto: 'Fondo Interviniente determinado.',
      accion: seleccionado?.solicitud_intervencion_id
        ? 'Determinar Fondo Interviniente en la Decisión.'
        : 'Derivado del tipo de trámite Fondo Compensador.',
      completo: seleccionado?.tipo_tramite === 'FONDO_COMPENSADOR'
        ? true
        : Boolean(decisionOrigenExpediente?.fondo_interviniente),
      obligatorio: true,
    },
  ];
  const controlesPreparacionPendientes = controlesPreparacionAdministrativa.filter(
    (control) => control.obligatorio && !control.completo,
  );
  const solicitudYaAprobada = decisiones.some(
    (decision) => decision.resultado === 'Aprobar intervención',
  );

  const etapaWorkflowDerivada = (() => {
    if (circuitoLegacy || !proximaAccionSeleccionada) return null;
    if (['COMPLETAR_PREPARACION', 'COMPLETAR_VALIDACION', 'REVALIDAR_EXPEDIENTE'].includes(proximaAccionSeleccionada.codigo)) return 'validacion';
    if (['INCORPORAR_OP', 'SELECCIONAR_PROVEEDOR', 'CONTROLAR_PROVEEDOR', 'REGULARIZAR_PROVEEDOR', 'REVISAR_DOCUMENTACION_OP', 'VINCULAR_OP_CONTRATACION'].includes(proximaAccionSeleccionada.codigo)) return 'op';
    if (proximaAccionSeleccionada.codigo === 'PREPARAR_DISPOSICION') return 'disposicion';
    if (proximaAccionSeleccionada.codigo === 'REGISTRAR_FORMALIZACION') return 'formalizacion';
    if (['CERRAR_EXPEDIENTE', 'ARCHIVAR_EXPEDIENTE', 'CONSULTAR_HISTORIAL'].includes(proximaAccionSeleccionada.codigo)) return 'archivo';
    return null;
  })();
  const etapaWorkflow = etapaWorkflowDerivada || (expedienteFirmado || expedienteArchivado
    ? 'archivo'
    : disposicionEmitida
      ? 'formalizacion'
      : seleccionado?.estado === 'VALIDADO'
        ? 'disposicion'
      : opConExtraccionFallida || tieneOP
          ? 'op'
          : validacionAdministrativaCompleta
            ? 'op'
            : 'validacion');

  const workflowSteps = [
    {
      id: 'validacion',
      texto: 'Validación',
      estado: validacionAdministrativaCompleta
        ? 'completed'
        : etapaWorkflow === 'validacion'
          ? 'current'
          : 'blocked',
    },
    {
      id: 'op',
      texto: 'Liquidación de Pago',
      estado: etapasOPCompletas
        ? 'completed'
        : opConExtraccionFallida
        ? 'attention'
        : opConBloqueoDeterministico
          ? 'attention'
        : opAnalizadaCorrectamente
          ? 'completed'
          : etapaWorkflow === 'op'
            ? 'current'
            : validacionAdministrativaCompleta
              ? 'current'
              : 'blocked',
    },
    {
      id: 'disposicion',
      texto: 'Disposición',
      estado: etapaDisposicionCompleta
        ? 'completed'
        : etapaWorkflow === 'disposicion'
          ? 'current'
          : 'blocked',
    },
    {
      id: 'formalizacion',
      texto: 'Formalización',
      estado: etapaFormalizacionCompleta
        ? 'completed'
        : disposicionEmitida
          ? 'current'
          : 'blocked',
    },
    {
      id: 'archivo',
      texto: 'Archivo',
      estado: expedienteArchivado
        ? 'completed'
        : expedienteFirmado
          ? 'current'
          : 'future',
    },
  ];

  function desplazarABloque(id: string) {
    const expedienteId = expedienteDetalleActual.current;
    window.setTimeout(() => {
      if (expedienteId !== expedienteDetalleActual.current) return;
      const destino = document.getElementById(id)
        || document.querySelector<HTMLElement>('.e32-panels [role="tabpanel"]:not([hidden])');
      if (!destino) return;
      if (!destino.hasAttribute('tabindex')) destino.tabIndex = -1;
      destino.focus({ preventScroll: true });
      destino.scrollIntoView({ block: 'start' });
    }, 0);
  }

  function abrirPestanaExpediente(tab: TabDetalle, bloque?: string) {
    protegerNavegacion(() => {
      setTabDetalle(tab);
      if (tab !== 'disposicion') setDetalleDisposicion(null);
      if (tab === 'validacion' && !circuitoLegacy) void consultarValidacion();
      if (bloque) desplazarABloque(bloque);
    });
  }

  function recordarRetornoDetalle() {
    if (documentoDetalle || detalleDisposicion || retornoHistorial.current) return;
    retornoDetalleModal.current = {
      tab: tabDetalle, scroll: window.scrollY,
      foco: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    };
  }

  function restaurarRetornoDetalle() {
    const retorno = retornoDetalleModal.current;
    retornoDetalleModal.current = null;
    if (!retorno) return false;
    setTabDetalle(retorno.tab);
    requestAnimationFrame(() => {
      window.scrollTo({ top: retorno.scroll, behavior: 'instant' });
      if (retorno.foco?.isConnected) retorno.foco.focus({ preventScroll: true });
    });
    return true;
  }

  function abrirDetalleDocumento(id: string, seccion?: 'analisis' | 'proveedor', conservarOrigen = true) {
    if (conservarOrigen) recordarRetornoDetalle();
    setMensaje('');
    setOrigenRelacionado(null);
    setDetalleDisposicion(null);
    setTabDetalle('documentos');
    setDocumentosVisitados((actuales) => recordarDocumentoVisitado(actuales, id));
    setDestinoDocumentoOP(seccion ? { id, seccion } : null);
    setDocumentoDetalle(id);
  }

  function abrirDetalleDisposicion(id: string, seccion: SeccionDisposicion = 'general', conservarOrigen = true) {
    if (conservarOrigen) recordarRetornoDetalle();
    setSeccionDisposicion(seccion);
    setMensaje('');
    setOrigenRelacionado(null);
    setDocumentoDetalle(null);
    setTabDetalle('disposicion');
    setDetalleDisposicion(id);
  }

  function abrirDetalleRelacionado(tipoActual: 'op' | 'disposicion', idActual: string, idDestino: string) {
    const tipoDestino = tipoActual === 'op' ? 'disposicion' : 'op';
    const vuelta = origenRelacionado?.tipo === tipoDestino && origenRelacionado.id === idDestino;
    if (tipoDestino === 'op') abrirDetalleDocumento(idDestino);
    else abrirDetalleDisposicion(idDestino, vuelta ? origenRelacionado?.seccion : undefined);
    if (!vuelta) setOrigenRelacionado({
      tipo: tipoActual, id: idActual,
      seccion: tipoActual === 'disposicion' ? seccionDisposicionVisible.current : undefined,
    });
    else enfocarVinculoRelacionado();
  }

  function volverAlDetalleDeOrigen() {
    if (!origenRelacionado) return false;
    if (origenRelacionado.tipo === 'op' && documentos.some((doc) => doc.id === origenRelacionado.id)) {
      abrirDetalleDocumento(origenRelacionado.id);
    } else if (origenRelacionado.tipo === 'disposicion') {
      abrirDetalleDisposicion(origenRelacionado.id, origenRelacionado.seccion);
    } else {
      setOrigenRelacionado(null);
      return false;
    }
    enfocarVinculoRelacionado();
    return true;
  }

  function referenciasHistorial(evento: EventoHistorial): ReferenciaHistorial[] {
    const referencias: ReferenciaHistorial[] = [];
    const documento = documentos.find((item) => item.id === (evento.documento_op_id || evento.entidad_origen_id));
    const numeroOP = textoMetadata(evento.metadatos, 'numero_op') || documento?.numero_op;
    const numeroDisposicion = textoMetadata(evento.metadatos, 'numero_disposicion');
    const esDisposicion = evento.tipo.startsWith('DISPOSICION_') || evento.entidad_origen === 'DISPOSICION';
    const acto = esDisposicion ? disposicionesEmitidas.find((item) => item.id_disposicion === evento.entidad_origen_id)
      || (numeroDisposicion
        ? disposicionesEmitidas.find((item) => item.numero_disposicion === numeroDisposicion)
        : evento.documento_op_id ? disposicionesPorDocumento.get(evento.documento_op_id) : undefined) : undefined;
    const contrato = contrataciones.find((item) => item.id === (textoMetadata(evento.metadatos, 'contratacion_id')
      || (evento.entidad_origen === 'CONTRATACION' ? evento.entidad_origen_id : null)));
    const proveedorRelacionado = contrataciones.find((item) => item.id === documento?.contratacion_id)?.proveedor_razon_social;
    if (evento.documento_op_id || numeroOP || documento?.tipo === 'OP') referencias.push({
      tipo: 'documento', id: documento?.id, etiqueta: numeroOP ? `Liquidación ${normalizarNumeroOP(numeroOP)}` : 'Liquidación sin número registrado',
      busqueda: documento ? [documento.nombre_archivo, documento.cuit_op, proveedorRelacionado].filter(Boolean).join(' ') : undefined,
    });
    else if (documento) referencias.push({ tipo: 'documento', id: documento.id, etiqueta: documento.nombre_archivo });
    if (acto || numeroDisposicion) referencias.push({
      tipo: 'disposicion', id: acto ? acto.documento_op_id || idDisposicionLegacy : undefined,
      etiqueta: `Disposición ${numeroDisposicion || acto?.numero_disposicion}`, busqueda: acto?.proveedor,
    });
    if (contrato) referencias.push({
      tipo: 'contratacion', id: contrato.id, etiqueta: `Contratación · ${contrato.objeto}`,
      busqueda: `${contrato.proveedor_razon_social} ${contrato.proveedor_cuit}`,
    });
    return referencias;
  }

  function consultarDesdeHistorial(referencia: ReferenciaHistorial, boton: HTMLButtonElement) {
    if (!referencia.id) return;
    retornoHistorial.current = { boton, scrollY: window.scrollY };
    if (referencia.tipo === 'documento') abrirDetalleDocumento(referencia.id);
    else if (referencia.tipo === 'disposicion') abrirDetalleDisposicion(referencia.id);
    else {
      setTabDetalle('contrataciones');
      setContratacionDetalle(referencia.id);
    }
  }

  function volverAlHistorial() {
    const origen = retornoHistorial.current;
    if (!origen) return false;
    retornoHistorial.current = null;
    setTabDetalle('historial');
    requestAnimationFrame(() => {
      window.scrollTo({ top: origen.scrollY, behavior: 'instant' });
      origen.boton.focus({ preventScroll: true });
    });
    return true;
  }

  function enfocarVinculoRelacionado() {
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('dialog[open] [data-detalle-relacionado]')?.focus({ preventScroll: true });
    });
  }

  function cerrarIncorporacion(tipo: 'op' | 'documento') {
    setIncorporacion(null);
    requestAnimationFrame(() => document.getElementById(`incorporar-${tipo}`)?.focus());
  }

  function abrirDestinoAccion(accion: { codigo: string; documento_op_id?: string | null; circuito_legacy?: boolean }, conservarOrigen = false, documentoActual?: string) {
    const { tab, bloque, seccionDisposicion: seccion } = destinoProximaAccion(
      accion.codigo, accion.documento_op_id, accion.circuito_legacy,
    );
    const id = accion.documento_op_id;
    if (!conservarOrigen && !documentoActual) retornoDetalleModal.current = null;
    if (tab === 'documentos' && id) {
      const proveedor = ['CONTROLAR_PROVEEDOR', 'REGULARIZAR_PROVEEDOR'].includes(accion.codigo);
      const seccion = proveedor ? 'proveedor' : 'analisis';
      if (documentoActual === id) {
        setDestinoDocumentoOP({ id, seccion });
        return;
      }
      abrirDetalleDocumento(id, seccion, conservarOrigen);
    } else if (tab === 'disposicion' && id) {
      abrirDetalleDisposicion(id, seccion, conservarOrigen);
    } else {
      retornoDetalleModal.current = null;
      setDocumentoDetalle(null);
      setDetalleDisposicion(null);
      setOrigenRelacionado(null);
      abrirPestanaExpediente(tab, bloque);
      if (accion.codigo === 'INCORPORAR_OP' && puedeIncorporarDocumentos(false, Boolean(accion.circuito_legacy), usuarioSesion?.rol)) setIncorporacion('op');
    }
  }

  async function continuarExpediente(expedienteId: string, documentoActual?: string, desdeDisposicion?: string) {
    const solicitud = ++consultaContinuidad.current;
    const vigente = () => expedienteDetalleActual.current === expedienteId && solicitud === consultaContinuidad.current;
    try {
      const res = await fetch(`${API_URL}/expedientes/${encodeURIComponent(expedienteId)}/proxima-accion`);
      if (!res.ok) throw new Error();
      const accion: ProximaAccionExpediente = await res.json();
      if (!vigente() || accion.expediente_id !== expedienteId) return;
      setProximasAcciones((actuales) => ({ ...actuales, [expedienteId]: accion }));
      if (desdeDisposicion && accion.documento_op_id === desdeDisposicion && accion.codigo === 'REGISTRAR_FORMALIZACION') return;
      abrirDestinoAccion(accion, Boolean(documentoActual || desdeDisposicion), documentoActual);
    } catch {
      if (vigente()) avisar('No se pudo consultar la próxima acción. El cambio registrado se conserva.', 'error');
    }
  }

  function navegarAProximaAccion() {
    if (!proximaAccionSeleccionada) return;
    protegerNavegacion(() => abrirDestinoAccion(proximaAccionSeleccionada, true));
  }

  const accionPrincipal = (() => {
    if (proximaAccionSeleccionada) {
      return {
        descripcion: proximaAccionSeleccionada.descripcion,
        etiqueta: !proximaAccionSeleccionada.circuito_legacy && ['CERRAR_EXPEDIENTE', 'ARCHIVAR_EXPEDIENTE'].includes(proximaAccionSeleccionada.codigo)
          ? 'Ir a cierre y archivo' : proximaAccionSeleccionada.etiqueta,
        ejecutar: navegarAProximaAccion,
        llevaAValidacion: destinoProximaAccion(
          proximaAccionSeleccionada.codigo, proximaAccionSeleccionada.documento_op_id, proximaAccionSeleccionada.circuito_legacy,
        ).bloque === 'expediente-validacion',
      };
    }

    if (expedienteTerminal) {
      return {
        descripcion: 'El Expediente está finalizado. Sus actuaciones permanecen disponibles para consulta histórica.',
        etiqueta: 'Consultar historial',
        ejecutar: () => abrirPestanaExpediente('historial', 'expediente-historial'),
      };
    }

    if (disposicionEmitida) {
      return {
        descripcion: 'La disposición fue emitida y se encuentra disponible para su descarga.',
        etiqueta: 'Ver disposición',
        ejecutar: () => abrirPestanaExpediente('disposicion', 'expediente-disposiciones'),
      };
    }

    if (opConExtraccionFallida) {
      return {
        descripcion: 'La Liquidación de Pago fue incorporada, pero requiere revisión antes de continuar.',
        etiqueta: 'Revisar documentación',
        ejecutar: () => abrirPestanaExpediente('documentos', 'expediente-documentos'),
      };
    }

    if (opAnalizadaCorrectamente) {
      return {
        descripcion: 'Administre el control y la Disposición desde cada Liquidación de Pago.',
        etiqueta: 'Ver Liquidaciones de Pago',
        ejecutar: () => abrirPestanaExpediente('documentos', 'expediente-documentos'),
      };
    }

    if (tieneOP) {
      return {
        descripcion: 'La Liquidación de Pago fue incorporada y está pendiente de análisis.',
        etiqueta: 'Analizar Liquidación de Pago',
        ejecutar: () => {
          setTabDetalle('documentos');
          setMostrarAnalisis(true);
          desplazarABloque('expediente-analisis');
        },
      };
    }

    if (validacionAdministrativaCompleta) {
      return {
        descripcion: 'La validación administrativa está completa. Corresponde incorporar la Liquidación de Pago.',
        etiqueta: 'Incorporar Liquidación de Pago',
        ejecutar: () => abrirPestanaExpediente('documentos', 'expediente-documentos'),
      };
    }

    if (validacion?.estado_general === 'VERDE' && seleccionado?.estado !== 'VALIDADO') {
      return {
        descripcion: 'Los controles están completos. Corresponde validar administrativamente el expediente.',
        etiqueta: 'Validar expediente',
        llevaAValidacion: true,
        ejecutar: () => abrirPestanaExpediente('validacion', 'expediente-validacion'),
      };
    }

    if (validacion?.estado_general === 'AMARILLO') {
      return {
        descripcion: 'La validación presenta observaciones que deben resolverse o acreditarse.',
        etiqueta: 'Completar checklist físico',
        llevaAValidacion: true,
        ejecutar: () => abrirPestanaExpediente('validacion', 'expediente-validacion'),
      };
    }

    return {
      descripcion: 'El expediente requiere completar su validación administrativa.',
      etiqueta: 'Completar validación',
      llevaAValidacion: true,
      ejecutar: () => abrirPestanaExpediente('validacion', 'expediente-validacion'),
    };
  })();

  const expedientesSolicitudSeleccionada = solicitudSeleccionada
    ? expedientes.filter(
      (expediente) => expediente.solicitud_intervencion_id
        === solicitudSeleccionada.id_solicitud,
    )
    : [];

  const proximaAccionSolicitud = (() => {
    if (!solicitudSeleccionada) return null;
    if (decisiones.length === 0) {
      return {
        etiqueta: 'Registrar decisión',
        descripcion: 'La Solicitud todavía no posee una decisión administrativa.',
      };
    }
    const expedientesSolicitud = expedientesSolicitudSeleccionada;
    if (expedientesSolicitud.length === 0) {
      const aprobada = decisiones.some(
        (decision) => decision.resultado === 'Aprobar intervención',
      );
      return aprobada
        ? {
            etiqueta: 'Crear expediente',
            descripcion: 'La intervención fue aprobada y todavía no posee Expediente.',
          }
        : {
            etiqueta: 'Revisar decisión',
            descripcion: 'La Solicitud no posee una decisión aprobatoria que habilite un Expediente.',
          };
    }
    const acciones = expedientesSolicitud
      .map((expediente) => proximasAcciones[expediente.id])
      .filter((accion): accion is ProximaAccionExpediente => Boolean(accion))
      .sort((a, b) => a.prioridad - b.prioridad
        || a.expediente_id.localeCompare(b.expediente_id));
    const accion = acciones[0];
    const expediente = accion
      ? expedientesSolicitud.find((item) => item.id === accion.expediente_id)
      : null;
    return accion
      ? {
          etiqueta: accion.etiqueta,
          descripcion: `${expediente?.numero_interno || accion.expediente_id}: ${accion.descripcion}`,
        }
      : {
          etiqueta: 'Consultar expedientes',
          descripcion: 'Revise los Expedientes derivados de esta Solicitud.',
        };
  })();

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img
            className="brand-product-logo"
            src="/branding/logo-sigd-st-sidebar.png"
            alt="SIGD-ST, Sistema Inteligente de Gestión Documental"
          />
          <div className="brand-institution">
            <img
              src="/branding/logo-consejo-escolar-general-alvarado.png"
              alt={parametrosInstitucionales?.organismo ?? "Consejo Escolar"}
            />
            <span>Secretaría Técnica</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          <button className={pantalla === 'inicio' ? 'active' : ''} onClick={volverAMesa}><LayoutDashboard aria-hidden="true" />Mesa de Control</button>
          <button className={pantalla === 'expedientes' ? 'active' : ''} onClick={() => protegerNavegacion(() => { setRetornoMesa(false); setPantalla('expedientes'); })}><FolderOpen aria-hidden="true" />Expedientes</button>
          <button className={pantalla === 'solicitudes' ? 'active' : ''} onClick={() => protegerNavegacion(() => { setRetornoMesa(false); void abrirSolicitudes(); })}><ClipboardList aria-hidden="true" />Solicitudes de Intervención</button>
          <button><Landmark aria-hidden="true" />Fondo Compensador</button>
          <button><Building2 aria-hidden="true" />SAE</button>
          <button><Building2 aria-hidden="true" />Infraestructura</button>
          <button><Bus aria-hidden="true" />Transporte</button>
          <button className={pantalla === 'administracion' ? 'active' : ''} onClick={() => protegerNavegacion(() => setPantalla('administracion'))}><Settings aria-hidden="true" />Administración</button>
        </nav>

        <div className="version">v1.0.0</div>
      </aside>

      <section className="content">
        {!(pantalla === 'solicitudes' && solicitudSeleccionada) && (
        <header className="topbar">
          <div>
            <h2>{pantalla === 'inicio' ? 'Mesa de Control' : pantalla === 'nuevo' ? 'Nuevo Expediente' : pantalla === 'detalle' ? 'Expediente Inteligente' : pantalla === 'solicitudes' ? solicitudSeleccionada ? 'Gestión de la Solicitud' : 'Solicitudes de Intervención' : pantalla === 'administracion' ? 'Administración' : 'Expedientes'}</h2>
            <span>
              {pantalla === 'inicio'
                ? 'Trabajo operativo de SIGD-ST'
                : pantalla === 'solicitudes'
                ? cargandoSolicitudes
                  ? 'Cargando solicitudes...'
                  : errorCargaSolicitudes
                    ? 'Solicitudes no disponibles'
                    : filtrosSolicitudesActivos
                      ? `${solicitudesFiltradas.length} de ${solicitudes.length} solicitudes`
                      : `${solicitudes.length} solicitudes registradas`
                : 'Secretaría Técnica'}
            </span>
          </div>
          <div className="topbar-actions">
            <div className="institutional-context">
              <strong>Secretaría Técnica</strong>
              <span>{parametrosInstitucionales?.organismo ?? "Consejo Escolar"}</span>
            </div>
            <UserMenu name={usuarioSesion.nombre} role={usuarioSesion.rol} onLogout={salirConGuardia} />
          </div>
        </header>
        )}

        {mensaje && <div className={`notice ${mensajeTipo}`}>{mensaje}</div>}

        <MesaControl visible={pantalla === 'inicio'} abrir={abrirDesdeMesa} etiquetaEstado={etiquetaEstado}
          restaurarPosicion={restaurarPosicionMesa} />

        {retornoMesa && pantalla === 'detalle' && <Button className="mesa-retorno" onClick={volverAMesa}>
          <ArrowLeft aria-hidden="true" /> Volver a Mesa de Control
        </Button>}

        {pantalla === 'nuevo' && (
          <section className="card expediente-alta">
            <SectionHeader title="Datos iniciales del expediente"
              actions={<Button onClick={abrirSolicitudes}><ArrowLeft aria-hidden="true" /> Volver a Solicitudes</Button>} />
            <div className="expediente-alta-datos">
              <Field label="Tipo de trámite">{(props) => <select {...props} defaultValue="FONDO_COMPENSADOR">
                <option value="FONDO_COMPENSADOR">Fondo Compensador</option>
                <option value="SAE" disabled>SAE (no disponible)</option>
                <option value="INFRAESTRUCTURA" disabled>Infraestructura (no disponible)</option>
              </select>}</Field>
              <Field label="Expediente interno">{(props) => <input {...props} value={numeroInterno} onChange={(e) => setNumeroInterno(e.target.value)} />}</Field>
              <Field label="Expediente GDEBA">{(props) => <input {...props} value={numeroGdeba} onChange={(e) => setNumeroGdeba(e.target.value)} />}</Field>
              <Field label="ID SUNA">{(props) => <input {...props} value={idSuna} onChange={(e) => setIdSuna(e.target.value)} />}</Field>
              <Field label="Ejercicio del expediente">{(props) => <input {...props} type="number" min={1900} max={9999}
                value={ejercicioAlta ?? parametrosInstitucionales?.ejercicio ?? ''}
                onChange={(evento) => setEjercicioAlta(evento.target.valueAsNumber || undefined)} />}</Field>
              <div className="expediente-alta-establecimiento">
                <span className="ds-field">Establecimiento</span>
                <SelectorEstablecimiento filas={establecimientosSuna.filter((fila) => !establecimientoIds.includes(fila.id))}
                  valor="" actualizar={(id) => { if (id) setEstablecimientoIds((anteriores) => [...anteriores, id]); }} />
                {establecimientoIds.length > 0 ? (
                  <ul>{establecimientoIds.map((id) => (
                    <li key={id}>{establecimientosSuna.find((fila) => fila.id === id)?.nombre_abreviado ?? 'Establecimiento no disponible'}{' '}
                      <button type="button" onClick={() => setEstablecimientoIds((anteriores) => anteriores.filter((actual) => actual !== id))}>Quitar</button>
                    </li>
                  ))}</ul>
                ) : <input aria-label="Descripción de establecimientos" value={establecimiento} onChange={(e) => setEstablecimiento(e.target.value)} />}
              </div>
              <div className="expediente-alta-objeto"><Field label="Objeto">{(props) => <textarea {...props}
                value={objeto} onChange={(e) => setObjeto(e.target.value)} />}</Field></div>
            </div>
            <ContratacionesAltaTable value={contratacionesAlta} onChange={setContratacionesAlta}
              ejercicioExpediente={ejercicioAlta ?? parametrosInstitucionales?.ejercicio} panoramica />
            <div className="expediente-alta-acciones ds-actions">
              <Button variant="primary" onClick={crearExpediente} disabled={contratacionesAlta.length === 0}>Crear expediente</Button>
            </div>
          </section>
        )}

        {pantalla === 'expedientes' && (
          <section className="card">
            <div className="card-title expedientes-list-header">
              <h3>Expedientes</h3>
              <div className="actions">
                <button className="secondary" type="button" onClick={cargarExpedientes} disabled={cargandoExpedientes}>
                  {cargandoExpedientes ? 'Actualizando...' : 'Actualizar'}
                </button>
                <button className="primary" type="button" onClick={() => setPantalla('nuevo')}>
                  + Nuevo Expediente Manual
                </button>
              </div>
            </div>
            {cargandoExpedientes ? (
              <p className="empty">Cargando expedientes...</p>
            ) : errorExpedientes ? (
              <div className="notice error">{errorExpedientes}</div>
            ) : (
              <ExpedientesTabla
                expedientes={expedientes}
                proximasAcciones={proximasAcciones}
                abrir={cargarDetalle}
              />
            )}
          </section>
        )}

        {pantalla === 'solicitudes' && (
          <section className="solicitudes-page">
            {!solicitudSeleccionada ? (
              <>
            <div className="solicitudes-toolbar">
              <button
                className="secondary"
                type="button"
                onClick={cargarSolicitudes}
                disabled={cargandoSolicitudes}
              >
                {cargandoSolicitudes ? 'Actualizando...' : 'Actualizar'}
              </button>
              {!mostrarFormularioSolicitud && (
                <button className="primary" type="button" onClick={abrirNuevaSolicitud}>
                  + Nueva Solicitud
                </button>
              )}
            </div>

            <PanelBusquedaFiltros
              placeholder="Buscar solicitud, establecimiento, SUNA o solicitante..."
              value={busquedaSolicitudes}
              onSearchChange={setBusquedaSolicitudes}
              quickFilters={filtrosRapidosSolicitudes}
              activeQuickFilter={filtroRapidoSolicitudes}
              onQuickFilterChange={setFiltroRapidoSolicitudes}
              advancedFilters={configuracionFiltrosAvanzadosSolicitudes}
              advancedFilterValues={filtrosAvanzadosSolicitudes}
              onAdvancedFilterChange={(key, value) =>
                setFiltrosAvanzadosSolicitudes((filtrosActuales) => ({
                  ...filtrosActuales,
                  [key]: value,
                }))
              }
              activeFilters={filtrosActivosSolicitudes}
              canClearFilters={filtrosSolicitudesActivos}
              onClearFilters={limpiarFiltrosSolicitudes}
            />

            {errorSolicitudes && <div className="notice error">{errorSolicitudes}</div>}

            <div
              className={`solicitud-create-region ${
                mostrarFormularioSolicitud ? 'open' : ''
              }`}
              aria-hidden={!mostrarFormularioSolicitud}
            >
              <div>
              <form className="card solicitud-create-panel" onSubmit={crearSolicitud}>
                <div className="card-title">
                  <h3>Nueva Solicitud</h3>
                  <span className="badge blue">Nueva intervención</span>
                </div>

                <div className="solicitud-suna-columnas"><div>
                <label>Número de solicitud</label>
                <p className="muted">
                  Se asignará automáticamente al registrar la Solicitud
                </p>

                <label>Procedencia</label>
                <select
                  value={solicitudProcedencia}
                  onChange={(e) => {
                    if (solicitudProcedencia === 'SUNA') setSolicitudEstablecimiento('');
                    setSolicitudProcedencia(e.target.value);
                    setSolicitudIdSuna('');
                    setArchivoSuna(null);
                    setDuplicadoSuna(null);
                    setConflictoSuna(false);
                    setAvisoDuplicadoSuna(false);
                    if (e.target.value === 'SUNA') {
                      setSolicitudFechaIngreso(fechaLocalISO());
                      setSolicitudEstablecimiento('');
                    }
                  }}
                >
                  <option value="">Seleccionar procedencia</option>
                  {procedenciasDisponibles.map((procedencia) => (
                    <option key={procedencia} value={procedencia}>
                      {procedencia}
                    </option>
                  ))}
                </select>

                {solicitudProcedencia === 'SUNA' ? <>
                  <label htmlFor="solicitud-id-suna">ID SUNA</label>
                  <input id="solicitud-id-suna" value={solicitudIdSuna} readOnly placeholder="Se obtiene del nombre del PNG" />
                </> : <>
                  <label htmlFor="solicitud-id-suna">ID SUNA</label>
                  <input id="solicitud-id-suna" value={solicitudIdSuna} onChange={(e) => setSolicitudIdSuna(e.target.value)} />
                </>}
                <label htmlFor="solicitud-fecha-ingreso">Fecha de ingreso a SIGD-ST</label>
                <input id="solicitud-fecha-ingreso" type="date" value={solicitudFechaIngreso}
                  readOnly={solicitudProcedencia === 'SUNA'} onChange={(e) => setSolicitudFechaIngreso(e.target.value)} />

                <label htmlFor="solicitud-establecimiento">Establecimiento</label>
                <SelectorEstablecimiento filas={establecimientosSuna} id="solicitud-establecimiento"
                  valor={solicitudEstablecimiento} actualizar={setSolicitudEstablecimiento} obligatorio />

                <label htmlFor="solicitud-solicitante">Solicitante</label>
                <input
                  id="solicitud-solicitante"
                  value={solicitudSolicitante}
                  onChange={(e) => setSolicitudSolicitante(e.target.value)}
                />

                <label htmlFor="solicitud-motivo">Motivo</label>
                <textarea
                  id="solicitud-motivo"
                  value={solicitudMotivo}
                  onChange={(e) => setSolicitudMotivo(e.target.value)}
                />

                <label htmlFor="solicitud-prioridad">Prioridad</label>
                <input
                  id="solicitud-prioridad"
                  value={solicitudPrioridad}
                  onChange={(e) => setSolicitudPrioridad(e.target.value)}
                />

                </div>
                <section className="respaldo-suna"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!guardandoSolicitud && e.dataTransfer.files[0]) incorporarArchivoSuna(e.dataTransfer.files[0]);
                  }}>
                  <h4>Respaldo documental SUNA</h4>
                  <label htmlFor="solicitud-archivo-suna">Arrastrá el PNG o seleccioná un archivo</label>
                  <input id="solicitud-archivo-suna" type="file" accept=".png,image/png" disabled={guardandoSolicitud}
                    onChange={(e) => {
                      if (e.target.files?.[0]) incorporarArchivoSuna(e.target.files[0]);
                      e.target.value = '';
                    }} />
                  {archivoSuna && <p>{archivoSuna.name}</p>}
                  {vistaSuna && <img src={vistaSuna} alt="Vista previa del PNG SUNA seleccionado" />}
                  {conflictoSuna && <Notice tone="warning" title="Este ID SUNA ya está registrado.">
                    {duplicadoSuna && <Button onClick={consultarDuplicadoSuna}>Consultar solicitud existente</Button>}
                  </Notice>}
                </section>
                </div>

                <div className="actions">
                  <button
                    className="secondary"
                    type="button"
                    onClick={cancelarNuevaSolicitud}
                    disabled={guardandoSolicitud}
                  >
                    Cancelar
                  </button>
                  <button className="primary" type="submit" disabled={guardandoSolicitud || (solicitudProcedencia === 'SUNA' && (!archivoSuna || conflictoSuna))}>
                    {guardandoSolicitud ? 'Registrando...' : 'Registrar solicitud'}
                  </button>
                </div>
              </form>
              </div>
            </div>

            {mostrarFormularioSolicitud && createPortal(
              <Modal title="Solicitud SUNA ya registrada" open={avisoDuplicadoSuna}
                onRequestClose={() => setAvisoDuplicadoSuna(false)}>
                <dl className="suna-duplicada-datos">
                  <dt>ID SUNA</dt><dd>{solicitudIdSuna}</dd>
                  {duplicadoSuna && <>
                    <dt>Número interno</dt><dd>{duplicadoSuna.numero_solicitud}</dd>
                    {duplicadoSuna.estado && <><dt>Estado</dt><dd>{duplicadoSuna.estado}</dd></>}
                    {duplicadoSuna.fecha_ingreso && <><dt>Fecha de ingreso</dt>
                      <dd>{formatearFechaArgentina(duplicadoSuna.fecha_ingreso)}</dd></>}
                  </>}
                </dl>
                <div className="actions">
                  <Button onClick={() => setAvisoDuplicadoSuna(false)} data-modal-initial-focus>Cerrar</Button>
                  {duplicadoSuna && <Button variant="primary" onClick={consultarDuplicadoSuna}>Consultar solicitud existente</Button>}
                </div>
              </Modal>, document.body)}
            <div
              className={`solicitudes-management ${
                solicitudSeleccionada ? 'has-selection' : 'without-selection'
              }`}
            >
                <section className="card solicitudes-table">
                  <div className="card-title">
                    <h3>Solicitudes registradas</h3>
                  </div>

                  {errorCargaSolicitudes ? (
                    <div className="notice error">{errorCargaSolicitudes}</div>
                  ) : cargandoSolicitudes ? (
                    <p className="empty">Cargando solicitudes...</p>
                  ) : solicitudes.length === 0 ? (
                    <p className="empty">No existen solicitudes registradas.</p>
                  ) : solicitudesFiltradas.length === 0 ? (
                    <p className="empty">
                      No se encontraron solicitudes que coincidan con los filtros aplicados.
                    </p>
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th>Número</th>
                          <th>ID SUNA</th>
                          <th>Establecimiento</th>
                          <th>Motivo</th>
                          <th>Prioridad</th>
                          <th>Estado</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {solicitudesFiltradas.map((solicitud) => (
                          <tr key={solicitud.id_solicitud}>
                            <td>
                              <strong className="solicitud-number">
                                {solicitud.numero_solicitud}
                              </strong>
                            </td>
                            <td>{solicitud.id_suna || '—'}</td>
                            <td>{solicitud.establecimiento}</td>
                            <td>
                              <span className="solicitud-reason" title={solicitud.motivo}>
                                {solicitud.motivo}
                              </span>
                            </td>
                            <td>{solicitud.prioridad}</td>
                            <td><span className="badge blue">{solicitud.estado}</span></td>
                            <td>
                              <button className="small-button" onClick={() => seleccionarSolicitud(solicitud)}>
                                Ver
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              </div>
              </>
            ) : (
              <div className="solicitud-case-page">
                <div className="solicitud-case-topbar">
                  <button className="secondary" type="button" onClick={retornoMesa ? volverAMesa : volverASolicitudes}>
                    <ArrowLeft aria-hidden="true" /> {retornoMesa ? 'Volver a Mesa de Control' : 'Volver a Solicitudes'}
                  </button>
                  <h3>Gestión de la Solicitud</h3>
                  <div className="topbar-actions">
                    <button className="secondary" type="button" disabled>Acciones</button>
                    <UserMenu name={usuarioSesion.nombre} role={usuarioSesion.rol} onLogout={salirConGuardia} />
                  </div>
                </div>

                <section className="card solicitud-case-header">
                  <div className="solicitud-case-title">
                    <span className="eyebrow">Número de Solicitud</span>
                    <h3>{solicitudSeleccionada.numero_solicitud}</h3>
                  </div>
                  <div className="solicitud-case-id-suna">
                    <span>ID SUNA</span>
                    <strong>{solicitudSeleccionada.id_suna || 'No disponible'}</strong>
                    {solicitudSeleccionada.respaldo_nombre && <RespaldoSuna key={solicitudSeleccionada.id_solicitud}
                      solicitudId={solicitudSeleccionada.id_solicitud} idSuna={solicitudSeleccionada.id_suna} nombre={solicitudSeleccionada.respaldo_nombre} />}
                  </div>
                </section>

                <section
                  className={`card solicitud-administrative-info ${
                    informacionAdministrativaExpandida ? 'expanded' : 'collapsed'
                  }`}
                >
                  <button
                    className="solicitud-administrative-info-toggle"
                    type="button"
                    aria-expanded={informacionAdministrativaExpandida}
                    aria-controls="solicitud-informacion-administrativa"
                    onClick={() => setInformacionAdministrativaExpandida(
                      (expandida) => !expandida,
                    )}
                  >
                    <span>
                      <strong>Información administrativa</strong>
                    </span>
                    <span aria-hidden="true">
                      {informacionAdministrativaExpandida ? '−' : '+'}
                    </span>
                  </button>

                  {informacionAdministrativaExpandida && (
                    <div
                      className="solicitud-administrative-info-grid"
                      id="solicitud-informacion-administrativa"
                    >
                      <article>
                        <span>Motivo</span>
                        <strong>{solicitudSeleccionada.motivo}</strong>
                      </article>
                      <article>
                        <span>Establecimiento</span>
                        <strong>{solicitudSeleccionada.establecimiento}</strong>
                      </article>
                      <article>
                        <span>Procedencia</span>
                        <strong>{solicitudSeleccionada.procedencia}</strong>
                      </article>
                      <article>
                        <span>Solicitante</span>
                        <strong>{solicitudSeleccionada.solicitante}</strong>
                      </article>
                      <article>
                        <span>Estado</span>
                        <strong>
                          <span className="badge blue">{etiquetaEstado(solicitudSeleccionada.estado)}</span>
                        </strong>
                      </article>
                      <article>
                        <span>Prioridad</span>
                        <strong>{solicitudSeleccionada.prioridad}</strong>
                      </article>
                      <article>
                        <span>Fondo Interviniente</span>
                        <strong>
                          {decisiones.find((decision) => decision.resultado === 'Aprobar intervención')?.fondo_interviniente
                            ? etiquetaFondoInterviniente(
                              decisiones.find((decision) => decision.resultado === 'Aprobar intervención')!.fondo_interviniente!,
                            )
                            : 'No determinado'}
                        </strong>
                      </article>
                      <article>
                        <span>Fecha de ingreso</span>
                        <strong>{formatearFechaArgentina(solicitudSeleccionada.fecha_ingreso)}</strong>
                      </article>
                    </div>
                  )}
                </section>

                <section className="solicitud-orientacion card" aria-label="Orientación operativa de la Solicitud">
                  <article>
                    <span>Próxima acción</span>
                    <strong>{proximaAccionSolicitud?.etiqueta || 'Consultar Solicitud'}</strong>
                    <small>{proximaAccionSolicitud?.descripcion || 'Revise la información disponible.'}</small>
                  </article>
                  <p>
                    Cada Expediente es una rama administrativa independiente y conserva su propio estado y próxima acción.
                  </p>
                </section>

                {expedientesSolicitudSeleccionada.length > 0 && (
                  <section className="solicitud-ramas" aria-labelledby="solicitud-ramas-title">
                    <div className="solicitud-ramas-heading">
                      <div>
                        <span className="eyebrow">Ramas administrativas</span>
                        <h3 id="solicitud-ramas-title">Expedientes derivados</h3>
                      </div>
                      <span>{expedientesSolicitudSeleccionada.length} en esta Solicitud</span>
                    </div>
                    <div className="solicitud-ramas-grid">
                      {expedientesSolicitudSeleccionada.map((expediente) => {
                        const accion = proximasAcciones[expediente.id];
                        const terminal = ['CERRADO', 'DESISTIDO', 'ARCHIVADO'].includes(expediente.estado);
                        return (
                          <article
                            className={`solicitud-rama-card${terminal ? ' terminal' : ''}`}
                            key={expediente.id}
                          >
                            <div className="solicitud-rama-identidad">
                              <strong>{expediente.numero_interno.trim() || 'Sin número interno asignado'}</strong>
                              <span className={claseEstado(expediente.estado)}>
                                {etiquetaEstado(expediente.estado)}
                              </span>
                            </div>
                            <span>{expediente.numero_gdeba || 'Sin número GDEBA'}</span>
                            <div className="solicitud-rama-accion">
                              <small>Próxima acción</small>
                              <strong>{accion?.etiqueta || 'Consultar expediente'}</strong>
                            </div>
                            <button
                              className="small-button"
                              type="button"
                              onClick={() => cargarDetalle(expediente)}
                            >
                              Ver expediente
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                <nav className="solicitud-case-tabs" aria-label="Secciones de la solicitud">
                  {[
                    ['tramitacion', 'Tramitación'],
                    ['historial', 'Historial'],
                  ].map(([id, texto]) => (
                    <button
                      className={tabGestionSolicitud === id ? 'active' : ''}
                      type="button"
                      key={id}
                      onClick={() => setTabGestionSolicitud(id as TabGestionSolicitud)}
                    >
                      {texto}
                    </button>
                  ))}
                </nav>

                <section className="card solicitud-detail">
                  {tabGestionSolicitud === 'tramitacion' && (
                      <>
                      <section id="solicitud-decision-administrativa" className="subcard solicitud-analysis-block">
                        <div className="card-title">
                          <div>
                            <span className="eyebrow">Tramitación</span>
                            <h3>Decisión sobre la Intervención</h3>
                            <p className="solicitud-analysis-intro">
                              Registre la decisión adoptada por la autoridad competente.
                            </p>
                          </div>
                          <button
                            className="small-button"
                            onClick={() => cargarDecisiones(solicitudSeleccionada.id_solicitud)}
                            disabled={cargandoDecisiones}
                          >
                            Actualizar
                          </button>
                        </div>

                        {errorDecisiones && (
                          <div className="notice error">{errorDecisiones}</div>
                        )}

                        <div className="decisiones-grid">
                          <form
                            className="decision-intervention-form"
                            onSubmit={crearDecision}
                          >
                            <h4>Nueva decisión</h4>

                            <div className="decision-brief-fields">
                              <div className="decision-field">
                                <label>Autoridad decisora</label>
                                <select
                                  value={decisionAutoridad}
                                  onChange={(e) => setDecisionAutoridad(e.target.value)}
                                  disabled={catalogoAutoridadesDecisoras.length === 0}
                                >
                                  <option value="">
                                    {catalogoAutoridadesDecisoras.length === 0 ? 'No disponible' : 'Seleccionar autoridad'}
                                  </option>
                                  {catalogoAutoridadesDecisoras.map((autoridad) => (
                                    <option key={autoridad} value={autoridad}>{autoridad}</option>
                                  ))}
                                </select>
                              </div>

                              <div className="decision-field">
                                <label>Fecha de decisión</label>
                                <input
                                  type="date"
                                  value={decisionFecha}
                                  onChange={(e) => setDecisionFecha(e.target.value)}
                                />
                              </div>

                              <div className="decision-field">
                                <label>Resultado</label>
                                <select
                                  value={decisionResultado}
                                  onChange={(e) => {
                                    const resultado = e.target.value;
                                    setDecisionResultado(resultado);
                                    if (resultado !== 'Aprobar intervención') {
                                      setDecisionFondoInterviniente('');
                                      setDecisionDescripcionFondo('');
                                      setErrorDecisiones('');
                                    }
                                  }}
                                  disabled={catalogoResultadosDecision.length === 0}
                                >
                                  <option value="">
                                    {catalogoResultadosDecision.length === 0 ? 'No disponible' : 'Seleccionar resultado'}
                                  </option>
                                  {catalogoResultadosDecision.map((resultado) => (
                                    <option
                                      disabled={
                                        resultado === 'Aprobar intervención'
                                        && solicitudYaAprobada
                                      }
                                      key={resultado}
                                      value={resultado}
                                    >
                                      {resultado}
                                    </option>
                                  ))}
                                </select>
                                {solicitudYaAprobada && (
                                  <div className="notice info">
                                    La intervención ya fue aprobada.
                                  </div>
                                )}
                              </div>

                              <div className="decision-field">
                                <label>Fondo Interviniente</label>
                                <select
                                  value={decisionFondoInterviniente}
                                  onChange={(e) => {
                                    const fondo = e.target.value;
                                    setDecisionFondoInterviniente(fondo);
                                    if (fondo !== 'OTRO') {
                                      setDecisionDescripcionFondo('');
                                    }
                                    setErrorDecisiones('');
                                  }}
                                  disabled={decisionResultado !== 'Aprobar intervención'}
                                >
                                  <option value="">
                                    {decisionResultado !== 'Aprobar intervención'
                                      ? 'Disponible para decisiones aprobatorias'
                                      : 'Seleccionar fondo'}
                                  </option>
                                  {catalogoFondos.map(({ codigo: fondo, denominacion, operativo }) => (
                                    <option key={fondo} value={fondo}>
                                      {denominacion}{!operativo ? " (sin circuito)" : ""}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            {decisionFondoInterviniente === 'OTRO' && (
                              <div className="decision-field decision-field-wide">
                                <label>Descripción del Fondo</label>
                                <input
                                  value={decisionDescripcionFondo}
                                  onChange={(e) => setDecisionDescripcionFondo(e.target.value)}
                                />
                              </div>
                            )}

                            <div className="decision-field decision-field-wide decision-foundation">
                              <label>Fundamento</label>
                              <textarea
                                rows={3}
                                value={decisionFundamento}
                                onChange={(e) => setDecisionFundamento(e.target.value)}
                              />
                            </div>

                            <div className="decision-submit-row">
                              <button
                                className="primary"
                                type="submit"
                                disabled={guardandoDecision}
                              >
                                {guardandoDecision
                                  ? 'Guardando...'
                                  : 'Guardar decisión'}
                              </button>
                            </div>
                          </form>

                          <div>
                            <h4>Decisiones sobre la intervención</h4>
                            {cargandoDecisiones ? (
                              <p className="empty">Cargando decisiones...</p>
                            ) : decisiones.length === 0 ? (
                              <p className="empty">
                                Todavía no hay decisiones para esta solicitud.
                              </p>
                            ) : (
                              <div className="decisiones-list">
                                {decisiones.map((decision) => {
                                  const expedientesDecision = expedientes.filter(
                                    (expediente) => (
                                      expediente.decision_administrativa_id
                                      === decision.id_decision
                                    ),
                                  );

                                  return (
                                    <article
                                      className={
                                        decisionRecienCreadaId === decision.id_decision
                                          ? 'decision-newly-created'
                                          : ''
                                      }
                                      key={decision.id_decision}
                                    >
                                      {decisionRecienCreadaId === decision.id_decision && (
                                        <span className="badge green">Decisión recién registrada</span>
                                      )}
                                      <strong>{formatearFechaArgentina(decision.fecha_decision)}</strong>
                                      <p>Autoridad: {decision.autoridad_decisora}</p>
                                      <p>Resultado: {decision.resultado}</p>
                                      <p>
                                        Fondo Interviniente:{' '}
                                        {etiquetaFondoInterviniente(decision.fondo_interviniente)}
                                      </p>
                                      {decision.descripcion_fondo && (
                                        <p>Descripción del Fondo: {decision.descripcion_fondo}</p>
                                      )}
                                      <p>Registrada por: {decision.usuario_registrante}</p>
                                      <p>{decision.fundamento}</p>

                                      {decision.resultado === 'Aprobar intervención'
                                        && decision.fondo_interviniente === 'FONDO_COMPENSADOR' && (
                                        <>
                                        <button
                                          className="secondary"
                                          type="button"
                                          onClick={() => mostrarFormularioExpediente(decision.id_decision)}
                                        >
                                          {expedientesDecision.length > 0
                                            ? 'Crear otro expediente'
                                            : 'Crear expediente'}
                                        </button>

                                        {decisionExpedienteActiva === decision.id_decision && (
                                          <form
                                            className="subcard"
                                            onSubmit={(evento) => crearExpedienteDesdeDecision(
                                              evento,
                                              decision.id_decision,
                                            )}
                                          >
                                            <h4>Crear Expediente derivado</h4>

                                            {errorExpedienteDecision && (
                                              <div className="notice error">
                                                {errorExpedienteDecision}
                                              </div>
                                            )}

                                            <label>Número de expediente interno</label>
                                            <input
                                              value={expedienteDecisionNumeroInterno}
                                              onChange={(e) => setExpedienteDecisionNumeroInterno(e.target.value)}
                                            />

                                            <label>Número de expediente GDEBA (opcional)</label>
                                            <input
                                              value={expedienteDecisionNumeroGdeba}
                                              onChange={(e) => setExpedienteDecisionNumeroGdeba(e.target.value)}
                                            />

                                            <label>Ejercicio del expediente<input type="number" min={1900} max={9999}
                                              value={ejercicioDecision ?? parametrosInstitucionales?.ejercicio ?? ''}
                                              onChange={(evento) => setEjercicioDecision(evento.target.valueAsNumber || undefined)} /></label>
                                            <ContratacionesAltaTable value={contratacionesDecision} onChange={setContratacionesDecision}
                                              ejercicioExpediente={ejercicioDecision ?? parametrosInstitucionales?.ejercicio} compact />

                                            <div className="actions">
                                              <button
                                                className="secondary"
                                                type="button"
                                                onClick={ocultarFormularioExpediente}
                                              >
                                                Cancelar
                                              </button>
                                              <button
                                                className="primary"
                                                type="submit"
                                                disabled={guardandoExpedienteDecision || contratacionesDecision.length === 0}
                                              >
                                                {guardandoExpedienteDecision
                                                  ? 'Creando...'
                                                  : 'Confirmar creación'}
                                              </button>
                                            </div>
                                          </form>
                                        )}
                                        </>
                                      )}

                                      {decision.resultado === 'Aprobar intervención'
                                        && !decision.fondo_interviniente && (
                                        <div className="notice info">
                                          La decisión no tiene un Fondo Interviniente determinado.
                                        </div>
                                      )}

                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </section>

                      </>
                  )}

                  {tabGestionSolicitud === 'historial' && (
                    <section
                      className="solicitud-history"
                      aria-live="polite"
                    >
                      <div className="solicitud-history-heading">
                        <h3>Timeline durable de la Solicitud</h3>
                        <p>
                          Cronología global de la Solicitud y de cada Expediente derivado.
                        </p>
                      </div>

                      {cargandoTimelineSolicitud ? (
                        <p className="empty">Cargando historial...</p>
                      ) : errorTimelineSolicitud ? (
                        <div className="notice error">{errorTimelineSolicitud}</div>
                      ) : timelineSolicitud.length === 0 ? (
                        <p className="empty">No existen eventos registrados.</p>
                      ) : (
                        <ol className="solicitud-history-list">
                          {timelineSolicitud.map((evento) => (
                            <li
                              className="solicitud-history-event"
                              key={`${evento.nivel}-${evento.tipo}-${evento.entidad_origen}-${evento.entidad_origen_id}-${evento.fecha_hora}`}
                            >
                              <div
                                className={`solicitud-history-marker ${evento.nivel.toLowerCase()}`}
                                aria-hidden="true"
                              />

                              <article>
                                <time dateTime={evento.fecha_hora}>
                                  {evento.precision_temporal === 'DIA'
                                    ? formatearFechaArgentina(evento.fecha_hora)
                                    : formatearFechaHora(evento.fecha_hora)}
                                </time>
                                <div className="solicitud-history-event-title">
                                  <h4>{evento.titulo}</h4>
                                  <span className={`badge ${evento.nivel === 'SOLICITUD' ? 'blue' : 'gray'}`}>
                                    {evento.nivel === 'SOLICITUD'
                                      ? 'Solicitud'
                                      : `${evento.metadatos.expediente_numero_interno || 'Expediente'}`}
                                  </span>
                                </div>
                                {evento.documento_op_id && (
                                  <span className="badge blue">
                                    {identidadAdministrativaOP(evento.metadatos)}
                                  </span>
                                )}
                                {evento.descripcion && <p>{evento.descripcion}</p>}
                                <div className="solicitud-history-metadata">
                                  {evento.usuario && <span>Usuario: {evento.usuario}</span>}
                                  {typeof evento.metadatos.resultado === 'string' && (
                                    <span>Resultado: {etiquetaEstado(evento.metadatos.resultado)}</span>
                                  )}
                                </div>
                                <details className="timeline-technical-details">
                                  <summary>Datos técnicos</summary>
                                  <span>{evento.entidad_origen} · {evento.entidad_origen_id}</span>
                                  {evento.expediente_id && <span>Expediente: {evento.expediente_id}</span>}
                                  {evento.documento_op_id && <span>Documento: {evento.documento_op_id}</span>}
                                </details>
                              </article>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  )}
                </section>

                <div className="solicitud-case-actions">
                  <button className="secondary" type="button" disabled>Imprimir Resumen</button>
                  <button className="secondary" type="button" disabled>Más acciones</button>
                  <button className="primary" type="button" disabled>Guardar y continuar</button>
                </div>
              </div>
            )}
          </section>
        )}

        {pantalla === 'detalle' && seleccionado && (
          <section className="expediente-page e32-expediente" key={seleccionado.id}>
            <div className="e32-header">
              <SectionHeader title={seleccionado.numero_interno.trim() || 'Sin número interno asignado'}
                detail={<>
                  <div className="expediente-encabezado-contexto"><span>{solicitudOrigenExpediente?.establecimiento || seleccionado.establecimiento || 'Establecimiento pendiente'}</span>
                  <span>{seleccionado.objeto || 'Objeto pendiente'}</span></div>
                </>}
                actions={<>
                  {circuitoLegacy && <span className="badge gray">Circuito histórico</span>}
                  <span className={estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).clase}>
                    {estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).texto}
                  </span>
                  <span>{fondoIntervinienteExpediente ? etiquetaFondoInterviniente(fondoIntervinienteExpediente) : 'Fondo sin informar'}</span>
                  {puedeEditarNumeros && <Button onClick={abrirEdicionNumeros}>Editar datos administrativos</Button>}
                </>}
              />
              {edicionNumeros && puedeEditarNumeros && (
                  <dialog className="modal-card modal-datos-administrativos" aria-label="Editar datos administrativos"
                    ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }}
                    onCancel={(e) => { e.preventDefault(); if (!guardandoNumeros) setEdicionNumeros(null); }}>
                    <form onSubmit={(e) => { e.preventDefault(); void guardarNumeros(); }}>
                      <h3>Editar datos administrativos</h3>
                      <label>Número interno
                        <input maxLength={255} value={edicionNumeros.interno} disabled={guardandoNumeros}
                          onChange={(e) => setEdicionNumeros({ ...edicionNumeros, interno: e.target.value })} />
                      </label>
                      <label>Número GDEBA (opcional)
                        <input maxLength={255} value={edicionNumeros.gdeba} disabled={guardandoNumeros}
                          onChange={(e) => setEdicionNumeros({ ...edicionNumeros, gdeba: e.target.value })} />
                      </label>
                      <label>Ejercicio del expediente
                        <input type="number" min={1900} max={9999} value={edicionNumeros.ejercicio ?? ''}
                          onChange={(e) => setEdicionNumeros({ ...edicionNumeros, ejercicio: e.target.valueAsNumber || undefined })} />
                      </label>
                      {errorNumeros && <p role="alert">{errorNumeros}</p>}
                      <div className="modal-datos-acciones">
                        <Button variant="neutral" disabled={guardandoNumeros} onClick={() => setEdicionNumeros(null)}>Cancelar</Button>
                        <Button variant="primary" type="submit" disabled={guardandoNumeros}>{guardandoNumeros ? 'Guardando…' : 'Guardar'}</Button>
                      </div>
                    </form>
                  </dialog>
              )}
            </div>
            <ExpedienteEconomia expedienteId={seleccionado.id} revision={revisionDetalle}
              aplica={seleccionado.tipo_tramite === 'FONDO_COMPENSADOR'}
              etapas={<Stages items={workflowSteps.map((etapa) => ({
                id: etapa.id, label: etapa.texto,
                status: etapa.estado === 'completed' ? 'Completa'
                  : circuitoLegacy && etapa.id === 'validacion' ? 'No aplica'
                    : etapa.estado === 'current' ? 'En curso'
                    : etapa.estado === 'attention' ? 'Requiere atención'
                      : etapa.estado === 'blocked' && !circuitoLegacy ? 'Bloqueada' : 'Pendiente',
              }))} />}>
              <section className="e32-next" aria-label="Próxima acción del expediente">
                <div><strong>{expedienteArchivado || (expedienteTerminal && accionPrincipal.etiqueta === 'Consultar historial') ? 'Modo consulta' : 'Próxima acción'}</strong>
                  <p>{accionPrincipal.descripcion}</p></div>
                {!expedienteArchivado && accionPrincipal.etiqueta !== 'Consultar historial' &&
                  <Button variant={accionPrincipal.etiqueta === 'Ir a cierre y archivo' ? 'secondary' : 'primary'} onClick={accionPrincipal.ejecutar}>{accionPrincipal.etiqueta}</Button>}
              </section>
            </ExpedienteEconomia>
            {errorCargaDetalle && <Notice tone="danger" title={errorCargaDetalle} />}
            {!seleccionado.numero_interno.trim() && !expedienteTerminal && <Notice tone="warning" title="Falta el número interno para validar administrativamente el expediente.">
              {puedeEditarNumeros && <Button onClick={abrirEdicionNumeros}>Completar número interno</Button>}
            </Notice>}
            {!circuitoLegacy && !expedienteTerminal && !validacionAdministrativaCompleta && <Notice tone="warning"
              title={`${textoValidacionAdministrativa[subiendoOP ? 'CONSULTANDO' : consultaValidacion]}. La emisión está bloqueada.`}>
              {!accionPrincipal.llevaAValidacion &&
                <Button onClick={() => abrirPestanaExpediente('validacion', 'expediente-validacion')}>
                  {consultaValidacion === 'PENDIENTE' ? 'Ir a validar o revalidar' : 'Consultar validación'}
                </Button>}
            </Notice>}
            {!expedienteTerminal && Boolean(analisis?.bloqueos_deterministicos?.length) && <Notice tone="danger" title="Bloqueos del análisis documental">
              <ul>{analisis?.bloqueos_deterministicos?.map((bloqueo, index) => <li key={index}>{bloqueo}</li>)}</ul>
            </Notice>}
            <div id="expediente-contenido-operativo" className="e32-panels">
              <Tabs<TabDetalle> label="Detalle del expediente" active={tabDetalle}
                onChange={(id) => { if (id !== tabDetalle) abrirPestanaExpediente(id); }}
                defer items={organizarPestanas({
                workflow: <>
                  <div className="expediente-resumen-operativo">
                  <section className="card expediente-origin-section">
                    <h3>Datos administrativos</h3>
                    <div className="expediente-summary-grid e33-admin">
                      <div className="expediente-summary-group">
                        <h4>Origen</h4>
                        <div><span>Ingreso</span><strong>{expedienteDeOrigenManual ? 'Manual' : 'Desde Solicitud'}</strong></div>
                        {!expedienteDeOrigenManual && <div><span>Solicitud</span>
                          {solicitudOrigenExpediente ? <button className="link e33-detail-link" type="button" onClick={abrirSolicitudOrigen}>
                            {solicitudOrigenExpediente.numero_solicitud}
                          </button> : <strong>{seleccionado.solicitud_intervencion_id || 'Pendiente de consulta'}</strong>}
                        </div>}
                        <div><span>ID SUNA</span><strong>{solicitudOrigenExpediente?.id_suna || seleccionado.id_suna || 'Sin informar'}</strong></div>
                        {solicitudOrigenExpediente?.respaldo_nombre && <RespaldoSuna key={solicitudOrigenExpediente.id_solicitud}
                          solicitudId={solicitudOrigenExpediente.id_solicitud} idSuna={solicitudOrigenExpediente.id_suna} nombre={solicitudOrigenExpediente.respaldo_nombre} />}
                      </div>
                      <div className="expediente-summary-group">
                        <h4>Decisión</h4>
                        {expedienteDeOrigenManual ? <p className="muted">No aplica · ingreso manual</p> : <>
                          <div><span>Resultado</span><strong>{decisionOrigenExpediente?.resultado || 'No disponible'}</strong></div>
                          <div><span>Autoridad</span><strong>{decisionOrigenExpediente?.autoridad_decisora || 'No disponible'}</strong></div>
                          <div><span>Fecha</span><strong>{formatearFechaArgentina(decisionOrigenExpediente?.fecha_decision)}</strong></div>
                        </>}
                      </div>
                      <div className="expediente-summary-group">
                        <h4>Trámite</h4>
                        <div><span>Tipo</span><strong>{seleccionado.tipo_tramite === 'FONDO_COMPENSADOR' ? 'Fondo Compensador' : seleccionado.tipo_tramite || 'No disponible'}</strong></div>
                        <div><span>Número GDEBA</span><strong>{seleccionado.numero_gdeba || 'Opcional · sin informar'}</strong></div>
                      </div>
                      {(seleccionado.fecha_cierre || seleccionado.fecha_archivo) && <div className="expediente-summary-group">
                        <h4>Cierre y archivo</h4>
                        {seleccionado.fecha_cierre && <div><span>Fecha de cierre</span><strong>{formatearFechaArgentina(seleccionado.fecha_cierre)}</strong></div>}
                        {seleccionado.fecha_archivo && <div><span>Fecha de archivo</span><strong>{formatearFechaArgentina(seleccionado.fecha_archivo)}</strong></div>}
                      </div>}
                    </div>
                  </section>
            <div id="expediente-finalizacion" className="expediente-scroll-target">
            {(!circuitoLegacy || seleccionado.estado === 'ARCHIVADO') && (
              <CompletitudExpedienteCard
                key={seleccionado.id}
                revision={revisionDetalle}
                expediente={seleccionado}
                pendientesAdministrativos={controlesPreparacionPendientes.map((control) => control.accion)}
                opsPendientesControl={documentosOP
                  .filter((documento) => documento.estado_op !== 'INVALIDADA')
                  .filter((documento) => !documento.contratacion_id || !documento.cuit_op || documento.importe_bruto_op == null)
                  .map((documento) => `${documento.id} · ${documento.nombre_archivo}`)}
                regularizacionContractualPendiente={seleccionado.tipo_tramite === 'FONDO_COMPENSADOR' && contrataciones.length === 0}
                puedeReabrir={['ADMINISTRADOR', 'SECRETARIO_TECNICO'].includes(usuarioSesion?.rol || '')}
                onFinalizado={(operacion) => {
                  if (expedienteDetalleActual.current !== seleccionado.id) return;
                  if (operacion === 'archivo') abrirPestanaExpediente('historial', 'expediente-historial');
                  else desplazarABloque('expediente-finalizacion');
                }}
              />
            )}
            </div>
                  </div>
                  <div className="e33-summary-tables">
                    <section className="card">
                      <CompactTable caption="Síntesis contractual">
                        <thead><tr><th scope="col">Objeto y proveedor</th><th scope="col">Estado</th></tr></thead>
                        <tbody>{contrataciones.length ? contrataciones.map((contrato) => <tr key={contrato.id}>
                          <td><button className="link e33-detail-link" type="button" onClick={() => {
                            setContratacionDetalle(contrato.id);
                            abrirPestanaExpediente('contrataciones');
                          }}>{contrato.objeto}</button><small>{contrato.proveedor_razon_social}</small></td>
                          <td><EstadoContrato estado={contrato.estado} /></td>
                        </tr>) : <tr><td colSpan={2}>{seleccionado.tipo_tramite === 'FONDO_COMPENSADOR' ? 'Sin contrataciones registradas' : 'No aplica al tipo de trámite'}</td></tr>}</tbody>
                      </CompactTable>
                    </section>
                    <section className="card">
                      <CompactTable caption="Disposiciones emitidas y formalizadas">
                        <thead><tr><th scope="col">Disposición</th><th scope="col">Liquidación de Pago</th><th scope="col">Importe</th><th scope="col">Estado</th></tr></thead>
                        <tbody>{disposicionesEmitidas.length ? disposicionesEmitidas.map((acto) => <tr key={acto.id_disposicion}>
                          <td><button className="link e33-detail-link" type="button" onClick={() => abrirDetalleDisposicion(
                            acto.documento_op_id || idDisposicionLegacy
                          )}>{acto.numero_disposicion}</button></td>
                          <td>{normalizarNumeroOP(acto.numero_op)}</td><td className="ds-amount">{moneda(acto.importe)}</td>
                          <td>{acto.estado_formalizacion === 'FORMALIZADA' || acto.fecha_formalizacion ? 'Formalizada' : 'Emitida'}</td>
                        </tr>) : disposicionEmitida ? <tr><td colSpan={4}>
                          <button className="link e33-detail-link" type="button" onClick={() => abrirPestanaExpediente('disposicion', 'expediente-disposiciones')}>
                            {seleccionado.numero_disposicion || 'Consultar disposición emitida'}
                          </button>
                        </td></tr> : <tr><td colSpan={4}>Sin disposiciones emitidas.</td></tr>}</tbody>
                      </CompactTable>
                    </section>
                  </div>
                </>,
                contrataciones: <>
            {seleccionado.tipo_tramite === 'FONDO_COMPENSADOR' && <ControlEconomicoContractual
              ejercicioExpediente={seleccionado.ejercicio ?? undefined}
              key={seleccionado.id}
              expedienteId={seleccionado.id}
              estadoExpediente={seleccionado.estado}
              responsable={responsableOP}
              contratos={contrataciones}
              ordenes={documentosOP}
              revision={revisionDetalle}
              seleccion={contratacionDetalle}
              onSeleccionar={setContratacionDetalle}
              onVolverAlOrigen={volverAlHistorial}
              nombreResponsable={(contrato) => nombreResponsableContrato(contrato, timeline, usuarioSesion)}
            />}
                  {seleccionado.tipo_tramite !== 'FONDO_COMPENSADOR' && <p className="empty">No aplica al tipo de trámite.</p>}
            {!circuitoLegacy && seleccionado.solicitud_intervencion_id && <div id="expediente-proveedor" className="expediente-scroll-target"><ProveedorActualCard
                expedienteId={seleccionado.id}
                seleccionadoPor={decisionUsuarioRegistrante}
                revisionProveedor={revisionDetalle}
                soloLectura={expedienteTerminal}
                omitirSinSeleccion={contrataciones.length > 0}
              /></div>}
                </>,
                documentos: <>
                  <section id="expediente-documentos" className="card b1-documents expediente-scroll-target">
                    {permiteIncorporacion && <div className="b1-upload-actions ds-actions">
                      <Button id="incorporar-op" variant="primary" disabled={!validacionAdministrativaCompleta || !contratosElegiblesOP.length}
                        onClick={() => { setMensaje(''); setIncorporacion('op'); }}>Incorporar Liquidación de Pago</Button>
                      <Button id="incorporar-documento" onClick={() => { setMensaje(''); setIncorporacion('documento'); }}>Incorporar documento</Button>
                    </div>}
                    {permiteIncorporacion && !contratosElegiblesOP.length && <p className="muted">Para incorporar una liquidación, registrá una contratación vigente.</p>}
                    <TablaDocumentosExpediente filas={documentos.map((doc) => {
                      const contrato = contrataciones.find((item) => item.id === doc.contratacion_id);
                      const { cuitIncompatible, acto } = contextoOperativoOP(doc);
                      return {
                        documento: doc,
                        contrato: contrato ? `${contrato.objeto} · ${contrato.proveedor_razon_social}` : undefined,
                        disposicion: acto?.numero_disposicion,
                        estadoEconomico: doc.tipo !== 'OP' || doc.estado_op === 'INVALIDADA' ? undefined
                          : cuitIncompatible ? 'CUIT incompatible'
                            : !contrato ? expedienteTerminal ? 'Vínculo contractual no registrado' : 'Vínculo contractual pendiente'
                              : doc.importe_bruto_op == null ? expedienteTerminal ? undefined : 'Análisis económico pendiente' : 'Bruto registrado',
                      };
                    })} historico={expedienteTerminal} onAbrir={(doc) => abrirDetalleDocumento(doc.id)} onArchivo={(doc, modo) => { void consultarArchivo(doc, modo); }} />
                  </section>
                  {permiteIncorporacion && <>
                    <Modal title="Incorporar Liquidación de Pago" className="b1-modal" open={incorporacion === 'op'}
                      onRequestClose={() => { if (!subiendoOP) cerrarIncorporacion('op'); }}>
                      {incorporacion === 'op' && mensaje && <Notice title={mensaje} tone={mensajeTipo === 'error' ? 'danger' : 'info'} />}
                      {!validacionAdministrativaCompleta && <Notice tone="warning" title={textoValidacionAdministrativa[consultaValidacion]}>
                        {consultaValidacion === 'PENDIENTE' ? 'Validá o revalidá el expediente para incorporar otra liquidación.' : 'Esperá o volvé a consultar antes de continuar.'}
                      </Notice>}
                      {!contratosElegiblesOP.length && <Notice tone="warning" title="No hay contrataciones vigentes">
                        Registrá una contratación vigente antes de incorporar una liquidación.
                      </Notice>}
                      <form className="b1-upload-form" onSubmit={(event) => { event.preventDefault(); void subirOP(); }}>
                        <Field label="Contratación asociada">{(props) => <select {...props} required value={contratacionOPSeleccionada}
                          disabled={subiendoOP || !contratosElegiblesOP.length} onChange={(e) => setContratacionOPSeleccionada(e.target.value)}>
                          <option value="">Seleccionar contratación</option>
                          {contratosElegiblesOP.map((item) => <option key={item.id} value={item.id}>
                            {item.objeto} · {item.proveedor_razon_social} · CUIT {formatearCUIT(item.proveedor_cuit)}
                          </option>)}
                        </select>}</Field>
                        {contratosElegiblesOP.filter(({ id }) => id === contratacionOPSeleccionada).map((contrato) =>
                          <p key={contrato.id}>Saldo contractual actual <strong>{moneda(contrato.saldo_pendiente)}</strong></p>)}
                        <Field label="Archivo PDF de la liquidación">{(props) => <input {...props} type="file" accept=".pdf"
                          ref={inputArchivoOP} disabled={subiendoOP} onChange={(e) => setArchivoOP(e.target.files?.[0] || null)} />}</Field>
                        <div className="ds-actions">
                          <Button variant="neutral" disabled={subiendoOP} onClick={() => cerrarIncorporacion('op')}>Cerrar</Button>
                          <Button type="submit" variant="primary" disabled={!incorporacionOPHabilitada({
                            permiso: permiteIncorporacion, validacionVigente: validacionAdministrativaCompleta, enviando: subiendoOP,
                            tieneArchivo: Boolean(archivoOP), vigentes: contratosElegiblesOP, seleccion: contratacionOPSeleccionada,
                          })}>{subiendoOP ? 'Incorporando…' : 'Incorporar Liquidación de Pago'}</Button>
                        </div>
                      </form>
                    </Modal>
                    <Modal title="Incorporar documento complementario" className="b1-modal" open={incorporacion === 'documento'}
                      onRequestClose={() => { if (!subiendoDoc) cerrarIncorporacion('documento'); }}>
                      {incorporacion === 'documento' && mensaje && <Notice title={mensaje} tone={mensajeTipo === 'error' ? 'danger' : 'info'} />}
                      <form className="b1-upload-form" onSubmit={(event) => { event.preventDefault(); void subirDocumento(); }}>
                        <Field label="Tipo de documento complementario">{(props) => <select {...props} value={tipoDoc} disabled={subiendoDoc}
                          onChange={(e) => setTipoDoc(e.target.value)}>
                          <option value="FACTURA">Factura</option>
                          <option value="REMITO">Remito</option>
                          <option value="CONFORMIDAD">Conformidad</option>
                          <option value="CAE">CAE</option>
                          <option value="ARCA">ARCA</option>
                          <option value="ARBA">ARBA</option>
                          <option value="ACTA_RECEPCION">Acta de Recepción</option>
                          <option value="CHECK_FACTURA">Checklist Facturas verificadas</option>
                          <option value="CHECK_REMITO">Checklist Remito / Conformidad</option>
                          <option value="CHECK_CAE">Checklist CAE</option>
                          <option value="CHECK_ARCA">Checklist ARCA</option>
                          <option value="CHECK_ARBA">Checklist ARBA</option>
                          <option value="OTRO">Otro</option>
                        </select>}</Field>
                        <Field label="Archivo complementario">{(props) => <input {...props} type="file" ref={inputArchivoDoc}
                          disabled={subiendoDoc} onChange={(e) => setArchivoDoc(e.target.files?.[0] || null)} />}</Field>
                        <div className="ds-actions">
                          <Button variant="neutral" disabled={subiendoDoc} onClick={() => cerrarIncorporacion('documento')}>Cerrar</Button>
                          <Button type="submit" variant="primary" disabled={subiendoDoc || !archivoDoc}>
                            {subiendoDoc ? 'Incorporando…' : 'Incorporar documento'}
                          </Button>
                        </div>
                      </form>
                    </Modal>
                  </>}
                  {documentos.filter((doc) => documentosVisitados.includes(doc.id)).map((doc) => {
                    const { cuitIncompatible, estadoOP, acto } = contextoOperativoOP(doc);
                    const esOP = doc.tipo === 'OP';
                    const invalida = estadoDocumento(doc) === 'INVALIDADA';
                    const contrato = contrataciones.find((item) => item.id === doc.contratacion_id);
                    const soloConsulta = expedienteTerminal || !puedeOperarDocumentos || invalida;
                    const acciones = accionesOP({
                      terminal: soloConsulta, estadoOP, cuitIncompatible,
                      habilitada: false, validacion: consultaValidacion, emitida: Boolean(acto),
                      formalizada: acto?.estado_formalizacion === 'FORMALIZADA', responsable: responsableOP,
                    });
                    const open = documentoDetalle === doc.id && tabDetalle === 'documentos';
                    const borradorInvalidacion = invalidacionesOP[doc.id];
                    const bloqueos = !esOP || invalida ? [] : [
                      ...(cuitIncompatible ? ['El CUIT de la liquidación difiere del proveedor contratado.'] : []),
                      ...(estadoDocumento(doc) === 'PENDIENTE_IDENTIFICACION' && !expedienteTerminal ? ['El número de liquidación está pendiente de identificación.'] : []),
                      ...(!doc.contratacion_id ? ['La liquidación no tiene una contratación vinculada.'] : []),
                      ...(!expedienteTerminal && !circuitoLegacy && !validacionAdministrativaCompleta
                        ? [`${textoValidacionAdministrativa[consultaValidacion]}. La emisión está bloqueada.`] : []),
                    ];
                    return <DetalleDocumentoExpediente key={doc.id} documento={doc} expedienteId={seleccionado.id} revision={revisionDetalle}
                      open={open} destinoOperativo={destinoDocumentoOP?.id === doc.id && !circuitoLegacy && !invalida ? destinoDocumentoOP : null}
                      tamanio={bytes(doc.tamano_bytes)} historico={expedienteTerminal}
                      contrato={contrato ? { objeto: contrato.objeto, proveedor: contrato.proveedor_razon_social, cuit: formatearCUIT(contrato.proveedor_cuit) } : undefined}
                      responsableInvalidacion={timeline.find((evento) => evento.tipo === 'OP_INVALIDADA' && evento.documento_op_id === doc.id)?.usuario || doc.invalidada_por}
                      onCerrar={() => {
                        if (volverAlDetalleDeOrigen()) return;
                        setDocumentoDetalle(null);
                        setDestinoDocumentoOP(null);
                        ++consultaContinuidad.current;
                        if (volverAlHistorial() || restaurarRetornoDetalle()) return;
                        requestAnimationFrame(() => {
                          const retorno = document.getElementById(destinoDocumento(doc.id)) || document.getElementById('expediente-documentos');
                          if (retorno) {
                            if (retorno.tagName !== 'BUTTON') retorno.tabIndex = -1;
                            retorno.focus({ preventScroll: true });
                          }
                        });
                      }}
                      onArchivo={(modo) => { void consultarArchivo(doc, modo); }}
                      mensaje={open && mensaje ? <Notice title={mensaje} tone={mensajeTipo === 'error' ? 'danger' : mensajeTipo === 'ok' ? 'success' : 'info'} /> : undefined}
                      bloqueos={bloqueos}
                      disposicion={esOP && (acto || (!circuitoLegacy && esOPCandidata(doc) && !expedienteTerminal)) ? <Button
                        data-detalle-relacionado onClick={() => abrirDetalleRelacionado('op', doc.id, doc.id)}>
                        {acto ? 'Ver disposición' : 'Ir a Disposiciones'}
                      </Button> : undefined}
                      control={esOP && !circuitoLegacy && !invalida ? <div className="liquidacion-controles">
                        <ControlEconomicoOPCard
                          expedienteId={seleccionado.id}
                          documento={doc}
                          contrataciones={contrataciones}
                          soloLectura={soloConsulta}
                          historico={expedienteTerminal}
                          permiteAnalisis={acciones.analizar}
                          puedeGestionarContratos={responsableOP}
                          usuarioAsociacion={timeline.find((evento) => evento.tipo === 'ACTUACION_ADMINISTRATIVA' && evento.documento_op_id === doc.id)?.usuario}
                          onAnalisisRegistrado={() => {
                            if (documentoEnConsulta.current === doc.id) void continuarExpediente(seleccionado.id, doc.id);
                          }}
                          onDocumentoRegistrado={(actualizado) => {
                            if (expedienteDetalleActual.current !== seleccionado.id || actualizado.id !== doc.id) return;
                            setDocumentos((actuales) => actuales.map((item) => item.id === doc.id ? { ...item, ...actualizado } : item));
                          }}
                        />
                        <ControlProveedorOPCard
                          expedienteId={seleccionado.id} documentoOpId={doc.id} nombreArchivo={doc.nombre_archivo}
                          seleccionadoPor={decisionUsuarioRegistrante} revisionProveedor={revisionDetalle}
                          soloLectura={soloConsulta} permiteControl={acciones.controlar} integradaEnOP
                          onControlRegistrado={() => {
                            if (documentoEnConsulta.current === doc.id) void continuarExpediente(seleccionado.id, doc.id);
                          }}
                        />
                        {acciones.invalidar && <div className="op-invalidation-area">
                          {!borradorInvalidacion ? <Button variant="critical" onClick={() => void prepararInvalidacionOP(doc.id)}>Invalidar Liquidación de Pago</Button>
                            : <div className="contract-inline-editor">
                              <Field label="Motivo obligatorio">{(props) => <textarea {...props} value={borradorInvalidacion.motivo}
                                onChange={(event) => {
                                  const motivo = event.target.value;
                                  setInvalidacionesOP((actuales) => ({ ...actuales, [doc.id]: { ...borradorInvalidacion, motivo } }));
                                }} required maxLength={4000} />}</Field>
                              <Checkbox checked={borradorInvalidacion.confirmado} onChange={(event) => {
                                const confirmado = event.target.checked;
                                setInvalidacionesOP((actuales) => ({ ...actuales, [doc.id]: { ...borradorInvalidacion, confirmado } }));
                              }}>
                                Confirmo que esta liquidación debe invalidarse y que quedará registrada en el historial.
                              </Checkbox>
                              <div className="ds-actions">
                                <Button variant="neutral" onClick={() => setInvalidacionesOP((actuales) => ({ ...actuales, [doc.id]: undefined }))}>Cancelar</Button>
                                <Button variant="critical" disabled={!borradorInvalidacion.motivo.trim() || !borradorInvalidacion.confirmado}
                                  onClick={() => void invalidarOrdenPago(doc.id)}>Confirmar invalidación</Button>
                              </div>
                            </div>}
                        </div>}
                      </div> : undefined}
                    />;
                  })}
                  {!circuitoLegacy && <details id="expediente-analisis" className="card e32-analysis" open={mostrarAnalisis || undefined} onToggle={(event) => setMostrarAnalisis(event.currentTarget.open)}>
                    <summary>Análisis inteligente</summary>
                  <div className="card">
                    <div className="card-title">
                      <h3>IA documental</h3>
                      {!expedienteTerminal && puedeOperarDocumentos && <Button variant="primary" onClick={analizarOP}>Ejecutar análisis</Button>}
                    </div>
                    {cargandoAnalisis ? (
                      <p className="empty">Recuperando análisis de la Liquidación de Pago...</p>
                    ) : errorAnalisis ? (
                      <div className="warning-panel">{errorAnalisis}</div>
                    ) : !analisis ? (
                      <p className="empty">Ejecutá el análisis para ver el resumen inteligente del expediente.</p>
                    ) : !analisis.op_detectada ? (
                      <div className="warning-panel">No existe una Liquidación de Pago cargada para analizar.</div>
                    ) : analisis.modo === 'EXTRACCION_FALLIDA' ? (
                      <div className="warning-panel">
                        <strong>
                          La Liquidación de Pago fue incorporada al expediente, pero no fue
                          posible extraer la información necesaria para generar la
                          disposición.
                        </strong>
                        <p>
                          No fue posible leer correctamente el contenido de la Liquidación de Pago.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className={`assistant-panel ${diag.color}`}>
                          <div className="assistant-main">
                            <span className="eyebrow">Asistente Administrativo Inteligente</span>
                            <h3>{diag.etiqueta}</h3>
                            <p>{diag.resumen}</p>
                            <div className="assistant-summary">
                              <p><CircleCheck className="inline-status-icon" aria-hidden="true" /> Proveedor: {analisis.proveedor || 'No detectado'}</p>
                              <p><CircleCheck className="inline-status-icon" aria-hidden="true" /> CUIT: {analisis.cuit || 'No detectado'}</p>
                              <p><CircleCheck className="inline-status-icon" aria-hidden="true" /> Facturas detectadas: {analisis.documentos_comerciales.length}</p>
                              <p><CircleCheck className="inline-status-icon" aria-hidden="true" /> Retenciones detectadas: {analisis.retenciones.length}</p>
                              <p><TriangleAlert className="inline-status-icon" aria-hidden="true" /> Faltantes: {analisis.faltantes.length}</p>
                            </div>
                            <strong>Recomendación: {diag.recomendacion}</strong>
                          </div>

                          <div className="assistant-side">
                            <div className={`risk-pill ${diag.color}`}>Riesgo {diag.riesgo}</div>
                            <div className="progress-number">{diag.porcentaje}%</div>
                            <div className="progress-track"><div style={{ width: `${diag.porcentaje}%` }} /></div>
                            <span>avance documental</span>
                            <div className="action-box">{diag.accion}</div>
                          </div>
                        </div>

                        {!!analisis.bloqueos_deterministicos?.length && (
                          <div className="notice error" role="alert">
                            <strong>Bloqueos determinísticos del circuito</strong>
                            <ul>{analisis.bloqueos_deterministicos.map((bloqueo) => <li key={bloqueo}>{bloqueo}</li>)}</ul>
                          </div>
                        )}
                        {!!analisis.advertencias_deterministicas?.length && (
                          <div className="notice warning">
                            <strong>Advertencias informativas</strong>
                            <ul>{analisis.advertencias_deterministicas.map((advertencia) => <li key={advertencia}>{advertencia}</li>)}</ul>
                          </div>
                        )}

                        <div className="intelligence-grid">
                          <div className={`intel-card ${comparacion.color}`}>
                            <span className="eyebrow">Comparador documental</span>
                            <h4>{comparacion.estado}</h4>
                            <p>{comparacion.mensaje}</p>
                            <dl>
                              <dt>Total de la liquidación</dt><dd>{formatearCentavosARS(comparacion.totalOpCentavos)}</dd>
                              <dt>Total facturas</dt><dd>{formatearCentavosARS(comparacion.totalFacturasCentavos)}</dd>
                              <dt>Diferencia</dt><dd>{formatearCentavosARS(comparacion.diferenciaCentavos)}</dd>
                            </dl>
                          </div>

                          <div className="intel-card blue">
                            <span className="eyebrow">Confiabilidad documental</span>
                            <h4>{confiabilidad.valor}%</h4>
                            <div className="progress-track"><div style={{ width: `${confiabilidad.valor}%` }} /></div>
                            <p>Prioridad de revisión: <strong>{confiabilidad.prioridad}</strong></p>
                          </div>
                        </div>

                        <div className="analysis-grid">
                          <div><strong>Proveedor</strong><p>{analisis.proveedor}</p></div>
                          <div><strong>CUIT</strong><p>{analisis.cuit}</p></div>
                          <div><strong>Fondo</strong><p>{analisis.fondo}</p></div>
                          <div><strong>Liquidación de Pago</strong><p>{normalizarNumeroOP(analisis.documento_registrado?.numero_op ?? analisis.liquidacion)}</p></div>
                          <div><strong>Fecha de emisión de la liquidación</strong><p>{analisis.fecha_op ? formatearFechaArgentina(analisis.fecha_op) : '-'}</p></div>
                          <div><strong>Importe bruto</strong><p>{moneda(analisis.importe_bruto)}</p></div>
                          <div><strong>Importe neto</strong><p>{moneda(analisis.importe_neto)}</p></div>
                          <div><strong>Total retenciones</strong><p>{moneda(analisis.importe_total_retenciones)}</p></div>
                          {analisis.contexto_uc && <div><strong>Importe contractual base</strong><p>{moneda(analisis.contexto_uc.importe_base)}</p></div>}
                          {analisis.contexto_uc && <div><strong>Vigencia de la configuración UC</strong><p>{formatearFechaArgentina(analisis.contexto_uc.vigencia_desde)}{analisis.contexto_uc.vigencia_hasta ? ` a ${formatearFechaArgentina(analisis.contexto_uc.vigencia_hasta)}` : ' · sin fecha de fin'}</p></div>}
                          <div><strong>Valor unitario de la UC</strong><p>{analisis.valor_uc == null ? '—' : moneda(analisis.valor_uc)}</p></div>
                          <div><strong>Cantidad de UC</strong><p>{formatearCantidadUC(analisis.cantidad_uc)}</p></div>
                          <div><strong>Procedimiento</strong><p>{analisis.procedimiento}</p></div>
                          <div><strong>Norma</strong><p>{analisis.norma_uc}</p></div>
                        </div>

                        <div className="subcard">
                          <h4>Checklist inteligente</h4>
                          <div className="checklist-grid">
                            <p className={analisis.op_detectada ? 'ok' : 'warn'}><IndicadorBinario completo={analisis.op_detectada} /> Liquidación cargada</p>
                            <p className={analisis.proveedor ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.proveedor)} /> Proveedor</p>
                            <p className={analisis.cuit ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.cuit)} /> CUIT</p>
                            <p className={analisis.documentos_comerciales.length ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.documentos_comerciales.length)} /> Facturas liquidadas</p>
                            <p className={!analisis.faltantes.includes('Remito o conformidad firmada') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Remito o conformidad firmada')} /> Remito / conformidad</p>
                            <p className={!analisis.faltantes.includes('Validación CAE') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Validación CAE')} /> CAE</p>
                            <p className={!analisis.faltantes.includes('Certificado Fiscal ARBA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Certificado Fiscal ARBA')} /> ARBA</p>
                            <p className={!analisis.faltantes.includes('Constancia ARCA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Constancia ARCA')} /> ARCA</p>
                          </div>
                        </div>


                        <div className="subcard evidence-card">
                          <h4>Evidencias verificadas</h4>
                          <p className="muted">
                            El sistema controla si el requisito está acreditado: archivo, checklist o dato automático de la liquidación.
                          </p>
                          <div className="evidence-grid">
                            <p className="ok"><CircleCheck className="inline-status-icon" aria-hidden="true" /> Liquidación <span>PDF cargado</span></p>
                            <p className={analisis.proveedor ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.proveedor)} /> Proveedor <span>Dato de la liquidación</span></p>
                            <p className={analisis.cuit ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.cuit)} /> CUIT <span>Dato de la liquidación</span></p>
                            <p className={analisis.documentos_comerciales.length ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.documentos_comerciales.length)} /> Facturas <span>{analisis.documentos_comerciales.length ? 'Detectadas en la liquidación' : 'Archivo o checklist'}</span></p>
                            <p className={!analisis.faltantes.includes('Remito o conformidad firmada') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Remito o conformidad firmada')} /> Remito / conformidad <span>Archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Validación CAE') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Validación CAE')} /> CAE <span>Consulta, archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Certificado Fiscal ARBA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Certificado Fiscal ARBA')} /> ARBA <span>Archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Constancia ARCA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Constancia ARCA')} /> ARCA <span>Archivo o checklist</span></p>
                          </div>
                          <div className="info-note">
                            Las retenciones son informativas: las calcula el sistema que emite la liquidación y no requieren carga documental separada.
                          </div>
                        </div>

                        {analisis.documentos_comerciales.length > 0 && (
                          <div className="subcard">
                            <h4>Facturas liquidadas</h4>
                            <table>
                              <thead><tr><th>Tipo</th><th>Número</th><th>Fecha</th><th>Importe</th></tr></thead>
                              <tbody>
                                {analisis.documentos_comerciales.map((doc, i) => (
                                  <tr key={i}>
                                    <td>{doc.tipo} {doc.letra}</td>
                                    <td>{doc.numero}</td>
                                    <td>{formatearFechaArgentina(doc.fecha)}</td>
                                    <td>{moneda(doc.importe)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        {analisis.retenciones.length > 0 && (
                          <div className="subcard">
                            <h4>Retenciones detectadas</h4>
                            <table>
                              <thead><tr><th>Concepto</th><th>Importe</th></tr></thead>
                              <tbody>
                                {analisis.retenciones.map((ret, i) => (
                                  <tr key={i}>
                                    <td>{ret.concepto}</td>
                                    <td>{moneda(ret.importe)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <div className="validation-columns">
                          <div>
                            <h4>Validaciones</h4>
                            {validacionesAnalisisVisibles.map((v, i) => <p key={i} className={v.startsWith('Bloqueo determinístico') ? 'warn' : 'ok'}>{v.startsWith('Bloqueo determinístico') ? <TriangleAlert className="inline-status-icon" aria-hidden="true" /> : <CircleCheck className="inline-status-icon" aria-hidden="true" />} {v}</p>)}
                          </div>
                          <div>
                            <h4>Faltantes</h4>
                            {analisis.faltantes.map((f, i) => <p key={i} className="warn"><TriangleAlert className="inline-status-icon" aria-hidden="true" /> {f}</p>)}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  </details>}
                </>,
                validacion: circuitoLegacy && !evidenciaAdministrativa.registro
                  ? <p className="empty">La validación digital no aplica al circuito histórico.</p>
                  : <>
                    <ValidacionExpediente
                      estado={circuitoLegacy ? 'HISTORICA' : estadoAdministrativoVista}
                      controles={validacion?.controles}
                      consultaControles={circuitoLegacy ? 'LISTA' : consultaControles}
                      terminal={expedienteTerminal || circuitoLegacy}
                      registro={registroAdministrativoVista}
                      motivoInvalidacion={evidenciaAdministrativa.invalidacion?.descripcion}
                      fechaInvalidacion={evidenciaAdministrativa.invalidacion?.fecha_hora}
                      onConsultar={() => void consultarValidacion()}
                      onReintentarVigencia={() => void refrescarDetalleActual()}
                      acciones={consultaControles === 'LISTA' && validacion ? <>
                        {validacion.estado_general === 'VERDE' && seleccionado.estado !== 'VALIDADO' && responsableOP && (
                          <Button variant="primary" onClick={() => void validarExpediente()}>
                            {estadoAdministrativoVista === 'REVALIDAR' ? 'Revalidar expediente' : 'Validar expediente'}
                          </Button>
                        )}
                        {validacion.estado_general === 'AMARILLO' && (puedeOperarDocumentos || responsableOP) && <>
                          {puedeOperarDocumentos && <Button ref={checklistTrigger} onClick={() => void cargarChecklistFisico()}>
                            Acreditar documentación física
                          </Button>}
                          {responsableOP && <div className="c-validacion-observacion">
                            <Field label="Motivo administrativo para validar con observaciones">{(props) => (
                              <textarea {...props} rows={2} value={motivoObservacion} onChange={(e) => setMotivoObservacion(e.target.value)} />
                            )}</Field>
                            <Button variant="primary" onClick={() => void validarConObservaciones()}>
                              {estadoAdministrativoVista === 'REVALIDAR' ? 'Revalidar con observaciones' : 'Validar con observaciones'}
                            </Button>
                          </div>}
                        </>}
                        {validacion.estado_general === 'ROJO' && !seleccionado.numero_interno.trim() && puedeEditarNumeros
                          && <Button onClick={abrirEdicionNumeros}>Completar número interno</Button>}
                      </> : undefined}
                    />
                    {!circuitoLegacy && !expedienteTerminal && <details id="expediente-preparacion"
                      className="card c-validacion-preparacion expediente-scroll-target"
                      open={controlesPreparacionPendientes.length > 0 || undefined}>
                      <summary>Preparación administrativa{controlesPreparacionPendientes.length > 0
                        ? ` · ${controlesPreparacionPendientes.length} pendiente(s)` : ' · Completa'}</summary>
                      <ul className="c-validacion-columns">
                        {controlesPreparacionAdministrativa.map((control) => (
                          <li key={control.texto}>
                            {control.completo ? <CircleCheck size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}
                            <span>{control.texto} <small>{control.completo ? 'Completo' : control.obligatorio ? 'Pendiente' : 'Opcional'}</small></span>
                          </li>
                        ))}
                      </ul>
                    </details>}
                  </>,
                disposicion: <DisposicionesExpediente
                  expedienteId={seleccionado.id}
                  revision={revisionDetalle}
                  ordenes={circuitoLegacy ? [] : documentosOP.filter(esOPCandidata).map((doc) => {
                    const { cuitIncompatible } = contextoOperativoOP(doc);
                    return { ...doc, proveedor: contrataciones.find((contrato) => contrato.id === doc.contratacion_id)?.proveedor_razon_social,
                      bloqueo: cuitIncompatible ? 'CUIT incompatible'
                        : consultaValidacion === 'PENDIENTE' ? seleccionado.estado === 'PENDIENTE_REVALIDACION'
                          ? 'Emisión bloqueada · requiere revalidación' : 'Emisión bloqueada · requiere validación'
                          : consultaValidacion === 'ERROR' ? 'Vigencia administrativa no verificada' : undefined };
                  })}
                  emitidas={disposicionesEmitidas}
                  terminal={expedienteTerminal || circuitoLegacy}
                  cargando={cargandoDisposicionEmitida}
                  error={errorDisposicionEmitida}
                  errorDescarga={errorDescargaDisposicion}
                  referencia={seleccionado.numero_disposicion}
                  fechaFirmaLegacy={circuitoLegacy ? seleccionado.fecha_firma : undefined}
                  selected={detalleDisposicion}
                  onSelect={(id) => protegerNavegacion(() => { setOrigenRelacionado(null); setSeccionDisposicion('general'); setDetalleDisposicion(id); })}
                  onDescargar={(id) => {
                    const acto = disposicionesPorDocumento.get(id === idDisposicionLegacy ? null : id)
                      || (id === idDisposicionLegacy ? disposicionesEmitidas.find((item) => !item.documento_op_id) : undefined);
                    if (acto) void descargarDisposicionEmitida(acto);
                  }}
                  renderDetalle={(fila, abierto, onCerrar, onBorrador) => {
                    const doc = documentosOP.find((item) => item.id === fila.id);
                    const acto = disposicionesPorDocumento.get(fila.id)
                      || (fila.id === idDisposicionLegacy ? disposicionesEmitidas.find((item) => !item.documento_op_id) : undefined);
                    const onAbrirOP = doc ? () => abrirDetalleRelacionado('disposicion', fila.id, doc.id) : undefined;
                    const cerrarDetalle = () => {
                      if (volverAlDetalleDeOrigen()) return;
                      ++consultaContinuidad.current;
                      if (volverAlHistorial() || restaurarRetornoDetalle()) setDetalleDisposicion(null);
                      else onCerrar();
                    };
                    if (doc && !circuitoLegacy) {
                      const { cuitIncompatible, estadoOP } = contextoOperativoOP(doc);
                      const contrato = contrataciones.find((item) => item.id === doc.contratacion_id);
                      return <DisposicionOPCard
                        expedienteId={seleccionado.id}
                        documentoOpId={doc.id}
                        nombreArchivo={doc.nombre_archivo}
                        revisionProveedor={revisionDetalle}
                        disposicionActual={acto}
                        soloLectura={expedienteTerminal}
                        estadoOP={estadoOP}
                        cuitIncompatible={cuitIncompatible}
                        responsable={responsableOP}
                        consultaValidacion={subiendoOP ? 'CONSULTANDO' : consultaValidacion}
                        onConsultarValidacion={() => { void refrescarDetalleActual(); }}
                        abierto={abierto} onCerrar={cerrarDetalle} onAbrirOP={onAbrirOP}
                        seccionInicial={abierto ? seccionDisposicion : 'general'}
                        alMostrarSeccion={(seccion) => { seccionDisposicionVisible.current = seccion; }}
                        onContinuar={() => void continuarExpediente(seleccionado.id, undefined, doc.id)}
                        registrarGuardia={registrarGuardiaBorrador}
                        onBorrador={onBorrador}
                        onActoActualizado={(actualizada) => {
                          if (expedienteDetalleActual.current !== actualizada.expediente_id) return;
                          setDisposicionesEmitidas((actuales) => [
                            ...actuales.filter((item) => item.id_disposicion !== actualizada.id_disposicion), actualizada,
                          ]);
                        }}
                        datosOP={{ numero: doc.numero_op, proveedor: contrato?.proveedor_razon_social, cuit: doc.cuit_op,
                          importe: doc.importe_bruto_op, establecimiento: seleccionado.establecimiento,
                          fondo: fondoIntervinienteExpediente ? etiquetaFondoInterviniente(fondoIntervinienteExpediente) : undefined }}
                      />;
                    }
                    return <ModalDisposicion titulo={`Disposición${fila.numero ? ` ${fila.numero}` : ''}`} open={abierto} onCerrar={cerrarDetalle}
                      seccionInicial={abierto ? seccionDisposicion : 'general'}
                      alMostrarSeccion={(seccion) => { seccionDisposicionVisible.current = seccion; }}
                      procesando={registrandoFirma || registrandoArchivo}
                      acciones={<>{onAbrirOP && <Button data-detalle-relacionado onClick={onAbrirOP}>Ver Liquidación de Pago</Button>}
                        {acto?.ruta_docx?.trim() && <Button onClick={() => void descargarDisposicionEmitida(acto)}>Descargar Word</Button>}</>}
                      avisos={<>
                        {!acto && <Notice tone="warning" title={errorDisposicionEmitida || 'Datos de la disposición no disponibles.'} />}
                        {mensajeFirma && <Notice tone={mensajeFirma.tipo === 'ok' ? 'success' : 'danger'} title={mensajeFirma.texto} />}
                        {errorDescargaDisposicion && <Notice tone="danger" title={errorDescargaDisposicion} />}
                        {mensaje && mensajeTipo === 'error' && <Notice tone="danger" title={mensaje} />}
                      </>}
                      general={<DatosDisposicion datos={[
                        ['Número', fila.numero], ['Liquidación vinculada', acto?.numero_op ? normalizarNumeroOP(acto.numero_op) : null], ['Proveedor', acto?.proveedor],
                        ['CUIT', acto?.cuit ? formatearCUIT(acto.cuit) : null], ['Establecimiento', acto?.establecimiento],
                        ['Fondo', acto?.fondo_interviniente ? etiquetaFondoInterviniente(acto.fondo_interviniente) : null], ['Importe bruto', acto?.importe == null ? null : moneda(acto.importe)], ['Objeto', acto?.objeto],
                        ['Fecha de emisión', acto?.fecha_emision ? formatearFechaHora(acto.fecha_emision) : null],
                      ]} />}
                      texto={acto?.texto_emitido ? <TextoDisposicion texto={acto.texto_emitido} /> : <p>Texto no registrado.</p>}
                      formalizacion={<>
                        <DatosDisposicion datos={[
                          ['Estado', acto ? estadoDisposicion(acto) === 'FORMALIZADA' || seleccionado.fecha_firma ? 'Formalizada' : 'Pendiente de formalización' : null],
                          ['Fecha de formalización', acto?.fecha_formalizacion || seleccionado.fecha_firma ? formatearFechaArgentina(acto?.fecha_formalizacion || seleccionado.fecha_firma) : null],
                          ['Fecha y hora de registro', acto?.registrado_formalizacion_en ? formatearFechaHoraArgentina(acto.registrado_formalizacion_en) : null],
                          ['Responsable', acto?.usuario_registro_formalizacion || seleccionado.usuario_registro_firma],
                        ]} />
                        {circuitoLegacy && !expedienteTerminal && responsableOP && acto && firmaPendiente
                          && disposicionEmitidaDetalle?.id_disposicion === acto.id_disposicion && (
                          <div className="d-editor">
                            <Field label="Fecha de formalización">{(props) => <input {...props} type="date"
                              value={fechaFirma} max={fechaLocalISO()} disabled={registrandoFirma} onChange={(event) => setFechaFirma(event.target.value)} />}</Field>
                            <Button variant="primary" onClick={() => void registrarFirma()} disabled={registrandoFirma || !fechaFirma}>
                              {registrandoFirma ? 'Registrando…' : 'Registrar firma'}
                            </Button>
                          </div>
                        )}
                        {circuitoLegacy && responsableOP && seleccionado.estado === 'FIRMADO' && <div className="d-editor">
                          <Field label="Fecha de archivo">{(props) => <input {...props} type="date" value={fechaArchivo}
                            min={seleccionado.fecha_firma || undefined} max={fechaLocalISO()} onChange={(event) => setFechaArchivo(event.target.value)} />}</Field>
                          <Button variant="primary" onClick={() => void registrarArchivo()} disabled={registrandoArchivo || !fechaArchivo}>
                            {registrandoArchivo ? 'Archivando…' : 'Archivar expediente'}
                          </Button>
                        </div>}
                      </>}
                    />;
                  }}
                />,
                historial: <HistorialActuaciones key={seleccionado.id} eventos={timeline} titulo="Historial del expediente" ancla="expediente-historial"
                  referenciasDe={referenciasHistorial} onConsultar={consultarDesdeHistorial} />,
              }, {
                contrataciones: contrataciones.length,
                documentos: documentos.length,
                disposicion: disposicionesEmitidas.length || Number(disposicionEmitida),
                historial: timeline.length,
              })} />
            </div>
          </section>
        )}

        {pantalla === 'administracion' && (
          <div className="administracion-page">
            <section className="card administracion-summary">
              <div className="card-title administracion-summary-heading">
                <div>
                  <h3>Administración</h3>
                  <p className="muted">
                    Configuración institucional y catálogos del sistema.
                  </p>
                </div>
                <span className="badge blue">Configuración</span>
              </div>

              <div className="admin-grid">
                <div>
                  <strong>Parámetros institucionales</strong>
                  <span>Datos del organismo, distrito y localidad.</span>
                </div>
                <div>
                  <strong>Catálogos administrativos</strong>
                  <span>Autoridades, resultados y datos auxiliares.</span>
                </div>
                <div>
                  <strong>Fondos y Unidad de Contratación</strong>
                  <span>Configuración institucional de fondos y UC.</span>
                </div>
                <div>
                  <strong>Usuarios y plantillas</strong>
                  <span>Permisos y plantillas documentales.</span>
                </div>
              </div>
            </section>

            {parametrosInstitucionales && <ConfiguracionInstitucional parametros={parametrosInstitucionales}
              alActualizar={(parametros) => {
                configurarZonaHorariaInstitucional(parametros.zona_horaria);
                setParametrosInstitucionales(parametros);
              }}
              puedeGestionar={['ADMINISTRADOR', 'SECRETARIO_TECNICO'].includes(usuarioSesion.rol)} />}
            {usuarioSesion.rol === 'ADMINISTRADOR' && <EstablecimientosAdmin actualizarCatalogo={() => void cargarCatalogosIntervencion()} />}
            <ProveedoresAdmin puedeGestionar={usuarioSesion.rol === 'ADMINISTRADOR' || usuarioSesion.rol === 'SECRETARIO_TECNICO'} />
          </div>
        )}
      </section>
      <ChecklistFisicoModal
        open={mostrarChecklistFisico && !expedienteTerminal && puedeOperarDocumentos && tabDetalle === 'validacion'}
        datos={checklistFisico}
        guardando={guardandoChecklist}
        error={mostrarChecklistFisico && mensajeTipo === 'error' ? mensaje : undefined}
        onChange={setChecklistFisico}
        onCerrar={() => {
          if (guardandoChecklist) return;
          setMostrarChecklistFisico(false);
          requestAnimationFrame(() => checklistTrigger.current?.focus({ preventScroll: true }));
        }}
        onGuardar={() => void guardarChecklistFisico()}
      />
    </main>
  );
}

function ExpedientesTabla({
  expedientes,
  proximasAcciones,
  abrir,
}: {
  expedientes: Expediente[];
  proximasAcciones: Record<string, ProximaAccionExpediente>;
  abrir: (exp: Expediente, contextual?: boolean) => void;
}) {
  if (expedientes.length === 0) return <p className="empty">No existen expedientes registrados.</p>;
  return (
    <div className="expedientes-table-wrap">
    <table>
      <thead><tr><th>Expediente</th><th>Expediente GDEBA</th><th>ID SUNA</th><th>Área</th><th>Estado</th><th>Establecimiento</th><th>Próxima acción</th><th></th></tr></thead>
      <tbody>
        {expedientes.map((exp) => (
          <tr key={exp.id}>
            <td>{exp.numero_interno}</td>
            <td>{exp.numero_gdeba || '-'}</td>
            <td>{exp.id_suna || '-'}</td>
            <td>Fondo Comp.</td>
            <td><span className={claseEstado(exp.estado)}>{etiquetaEstado(exp.estado)}</span></td>
            <td>{exp.establecimiento || '-'}</td>
            <td className="next-action-cell">
              {proximasAcciones[exp.id] && proximasAcciones[exp.id].codigo !== 'CONSULTAR_HISTORIAL'
                ? <button type="button" className="link" onClick={() => abrir(exp, true)}>{proximasAcciones[exp.id].etiqueta}</button>
                : 'Consultar expediente'}
            </td>
            <td><button className="small-button" onClick={() => abrir(exp)}>Abrir</button></td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <AuthGate>{(usuario, salir) => <App usuarioSesion={usuario} onLogout={salir} />}</AuthGate>,
);
