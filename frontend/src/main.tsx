import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Archive,
  ArrowLeft,
  Building2,
  Bus,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleDot,
  Circle,
  CircleX,
  ClipboardList,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  FolderOpen,
  History,
  Landmark,
  LayoutDashboard,
  PenLine,
  ReceiptText,
  ScanSearch,
  Search,
  Settings,
  TriangleAlert,
} from 'lucide-react';
import { API_URL } from './api/config';
import { consultarArchivoDocumento, descargarArchivoDisposicion } from './api/documentos';
import { authenticatedFetch as fetch } from './api/auth';
import { respuestaDetalleVigente, suscribirRefrescoPorMutacion } from './api/mutationRefresh.mjs';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from './utils/fechas';
import { normalizarNumeroOP } from './utils/identidadOP';
import { formatearCentavosARS, formatearMonedaARS, importeACentavos, sumarImportesCentavos } from './utils/moneda.mjs';
import { accionesOP, resolverConsultaValidacion, type EstadoConsultaValidacion } from './api/validacionAdministrativa.mjs';
import { AuthGate } from './components/AuthGate';
import { PanelBusquedaFiltros } from './components/PanelBusquedaFiltros';
import {
  ControlProveedorOPCard,
} from './components/proveedores/ControlProveedorOPCard';
import { DisposicionOPCard } from './components/disposiciones/DisposicionOPCard';
import { ProveedorActualCard } from './components/proveedores/ProveedorActualCard';
import { ProveedoresAdmin } from './components/proveedores/ProveedoresAdmin';
import { CompletitudExpedienteCard } from './components/expedientes/CompletitudExpedienteCard';
import { ContratacionesAltaTable } from './components/expedientes/ContratacionesAltaTable';
import { ControlEconomicoContractual } from './components/expedientes/ControlEconomicoContractual';
import { ControlEconomicoOPCard } from './components/expedientes/ControlEconomicoOPCard';
import { obtenerSesion } from './api/auth';
import type { UsuarioSesion } from './api/auth';
import { listarContrataciones } from './api/contrataciones';
import type { Contratacion, ContratacionInput } from './api/contrataciones';
import { invalidarOP } from './api/contrataciones';
import {
  formalizarDisposicion,
  obtenerDisposicionOP,
} from './api/disposiciones';
import './styles.css';

const procedenciasDisponibles = [
  'SUNA',
  'MESA DE ENTRADA',
  'CORREO ELECTRÓNICO',
  'OTRA',
];
const fondosIntervinientesDisponibles = [
  'FONDO_COMPENSADOR',
  'CUFP',
  'OTRO',
];

type Pantalla = 'inicio' | 'nuevo' | 'expedientes' | 'detalle' | 'solicitudes' | 'administracion';
type TabDetalle = 'workflow' | 'documentos' | 'ia' | 'validacion' | 'disposicion' | 'historial';
type TabGestionSolicitud = 'tramitacion' | 'historial';

type TrabajoMesa = {
  clave: string;
  tipo: 'Solicitud' | 'Expediente';
  identificador: string;
  establecimiento: string;
  asunto: string;
  estado: string;
  accion: string;
  prioridad?: string;
  fecha: string;
  abrir: () => void;
};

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

const CONTROLES_OBLIGATORIOS_VALIDACION = new Set([
  'Expediente interno',
  'Establecimiento',
  'Objeto',
]);

type Expediente = {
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

type EventoTimelineExpediente = {
  tipo: string;
  fecha_hora: string;
  titulo: string;
  descripcion: string | null;
  usuario: string | null;
  entidad_origen: string;
  entidad_origen_id: string;
  documento_op_id: string | null;
  metadatos: Record<string, string | number | boolean | null>;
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
};

type DisposicionEmitida = import('./api/disposiciones').DisposicionEmitida;

type ChecklistFisico = {
  expediente_id?: string;
  factura: boolean;
  remito_conformidad: boolean;
  cae: boolean;
  arca: boolean;
  arba: boolean;
  observaciones?: string | null;
  usuario?: string;
  fecha?: string;
};

type AnalisisOP = {
  expediente_id: string;
  modo: string;
  op_detectada: boolean;
  proveedor: string | null;
  cuit: string | null;
  fondo: string | null;
  orden_pago: string | null;
  liquidacion: string | null;
  fecha_op: string | null;
  importe_bruto: string | number | null;
  importe_neto: string | number | null;
  importe_total_retenciones?: string | number | null;
  valor_uc: number;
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
    maximumFractionDigits: 20,
    useGrouping: true,
  }).format(cantidad);
}

function formatearFechaHora(valor: string) {
  return formatearFechaHoraArgentina(valor);
}

function formatearFecha(valor: string) {
  return formatearFechaArgentina(valor);
}

function fechaLocalISO(fecha = new Date()) {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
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
  return numero ? `OP ${normalizarNumeroOP(numero)}` : 'OP sin número registrado';
}

function etiquetaFondoInterviniente(fondo: string | null) {
  const etiquetas: Record<string, string> = {
    FONDO_COMPENSADOR: 'Fondo Compensador',
    CUFP: 'CUFP',
    OTRO: 'Otro',
  };
  return fondo ? etiquetas[fondo] || fondo : 'No determinado';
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

function claseValidacion(estado: string) {
  if (estado === 'OK') return 'badge green';
  if (estado === 'ADVERTENCIA') return 'badge yellow';
  return 'badge red';
}

function iconoValidacion(estado: string) {
  if (estado === 'OK') return <CircleCheck aria-hidden="true" />;
  if (estado === 'ADVERTENCIA') return <TriangleAlert aria-hidden="true" />;
  return <CircleX aria-hidden="true" />;
}

function IndicadorBinario({ completo }: { completo: boolean }) {
  return completo
    ? <CircleCheck className="inline-status-icon" aria-hidden="true" />
    : <Circle className="inline-status-icon" aria-hidden="true" />;
}

function IconoEtapaWorkflow({ id, completada }: { id: string; completada: boolean }) {
  if (completada) return <Check aria-hidden="true" />;
  if (id === 'validacion') return <CircleCheck aria-hidden="true" />;
  if (id === 'op') return <ReceiptText aria-hidden="true" />;
  if (id === 'disposicion') return <FileSignature aria-hidden="true" />;
  if (id === 'formalizacion') return <PenLine aria-hidden="true" />;
  return <Archive aria-hidden="true" />;
}

function etiquetaValidacion(estado: string) {
  if (estado === 'OK') return 'Cumplido';
  if (estado === 'ADVERTENCIA') return 'Advertencia';
  return 'Error bloqueante';
}

function diagnosticoIA(analisis: AnalisisOP | null) {
  if (!analisis || !analisis.op_detectada) {
    return { color: 'rojo', etiqueta: 'Sin análisis documental', riesgo: 'ALTO', porcentaje: 0, resumen: 'Todavía no hay datos suficientes para emitir un diagnóstico.', recomendacion: 'Cargar una Orden de Pago y ejecutar el análisis documental.', accion: 'Analizar documentación' };
  }

  if (analisis.bloqueos_deterministicos?.length) {
    return {
      color: 'rojo',
      etiqueta: 'Bloqueo administrativo',
      riesgo: 'ALTO',
      porcentaje: 0,
      resumen: analisis.bloqueos_deterministicos.join(' '),
      recomendacion: 'No continuar hasta resolver los bloqueos determinísticos informados por el backend.',
      accion: 'Regularizar la OP',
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
    return { color: 'verde', etiqueta: 'Puede continuar', riesgo: 'BAJO', porcentaje, resumen: `He analizado la OP ${normalizarNumeroOP(analisis.orden_pago)} y no observo inconsistencias económicas relevantes.`, recomendacion: 'Puede avanzar a revisión final si la documentación respaldatoria está completa.', accion: 'Continuar trámite' };
  }

  if (tieneEconomia) {
    return { color: 'amarillo', etiqueta: 'Completar documentación', riesgo: 'MEDIO', porcentaje, resumen: `He interpretado la OP ${normalizarNumeroOP(analisis.orden_pago)}. Las facturas detectadas son consistentes con el monto total, pero todavía hay documentación pendiente.`, recomendacion: 'Solicitar o cargar los faltantes antes de emitir disposición.', accion: 'Completar documentación' };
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
      mensaje: 'No hay información suficiente para comparar OP y facturas.',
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
      mensaje: 'La suma de facturas coincide con el monto total de la OP.',
    };
  }

  return {
    estado: 'Inconsistente',
    color: 'rojo',
    totalOpCentavos,
    totalFacturasCentavos,
    diferenciaCentavos,
    mensaje: 'La suma de facturas no coincide con el monto total de la OP.',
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

function App() {
  const solicitudAnalisisActual = useRef(0);
  const solicitudTimelineActual = useRef(0);
  const solicitudDetalleActual = useRef(0);
  const solicitudRefrescoDetalleActual = useRef(0);
  const solicitudExpedientesActual = useRef(0);
  const [revisionDetalle, setRevisionDetalle] = useState(0);
  const [pantalla, setPantalla] = useState<Pantalla>('inicio');
  const [tabDetalle, setTabDetalle] = useState<TabDetalle>('workflow');
  const [expedientes, setExpedientes] = useState<Expediente[]>([]);
  const [proximasAcciones, setProximasAcciones] = useState<
    Record<string, ProximaAccionExpediente>
  >({});
  const [cargandoExpedientes, setCargandoExpedientes] = useState(false);
  const [errorExpedientes, setErrorExpedientes] = useState('');
  const [seleccionado, setSeleccionado] = useState<Expediente | null>(null);
  const [edicionNumeros, setEdicionNumeros] = useState<{ interno: string; gdeba: string } | null>(null);
  const [guardandoNumeros, setGuardandoNumeros] = useState(false);
  const [errorNumeros, setErrorNumeros] = useState('');
  const [usuarioSesion, setUsuarioSesion] = useState<UsuarioSesion | null>(null);
  const [contrataciones, setContrataciones] = useState<Contratacion[]>([]);
  const [errorCargaDetalle, setErrorCargaDetalle] = useState('');
  const [contratacionesAlta, setContratacionesAlta] = useState<ContratacionInput[]>([]);
  const [contratacionesDecision, setContratacionesDecision] = useState<ContratacionInput[]>([]);
  const [contratacionOPSeleccionada, setContratacionOPSeleccionada] = useState('');
  const [opInvalidacionActiva, setOPInvalidacionActiva] = useState<string | null>(null);
  const [motivoInvalidacionOP, setMotivoInvalidacionOP] = useState('');
  const [confirmarInvalidacionOP, setConfirmarInvalidacionOP] = useState(false);
  const [documentos, setDocumentos] = useState<Documento[]>([]);
  const [timeline, setTimeline] = useState<EventoTimelineExpediente[]>([]);
  const [analisis, setAnalisis] = useState<AnalisisOP | null>(null);
  const [cargandoAnalisis, setCargandoAnalisis] = useState(false);
  const [errorAnalisis, setErrorAnalisis] = useState('');
  const [validacion, setValidacion] = useState<Validacion | null>(null);
  const [validacionAdministrativa, setValidacionAdministrativa] =
    useState<ValidacionAdministrativa | null>(null);
  const [consultaValidacion, setConsultaValidacion] = useState<EstadoConsultaValidacion>('CONSULTANDO');
  const solicitudValidacionActual = useRef(0);
  const expedienteDetalleActual = useRef<string | null>(null);
  const [disposicionEmitidaDetalle, setDisposicionEmitidaDetalle] = useState<DisposicionEmitida | null>(null);
  const [disposicionesEmitidas, setDisposicionesEmitidas] = useState<DisposicionEmitida[]>([]);
  const [cargandoDisposicionEmitida, setCargandoDisposicionEmitida] = useState(false);
  const [errorDisposicionEmitida, setErrorDisposicionEmitida] = useState('');
  const [mostrarTextoDisposicionEmitida, setMostrarTextoDisposicionEmitida] = useState(false);
  const [fechaFirma, setFechaFirma] = useState('');
  const [registrandoFirma, setRegistrandoFirma] = useState(false);
  const firmaEnCurso = useRef(false);
  const [mensajeFirma, setMensajeFirma] = useState<{
    texto: string;
    tipo: 'ok' | 'error';
  } | null>(null);
  const [fechaArchivo, setFechaArchivo] = useState('');
  const [registrandoArchivo, setRegistrandoArchivo] = useState(false);
  const [checklistFisico, setChecklistFisico] = useState<ChecklistFisico>({ factura: false, remito_conformidad: false, cae: false, arca: false, arba: false, observaciones: '' });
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
  const [cargandoDecisionesMesa, setCargandoDecisionesMesa] = useState(false);
  const [errorDecisionesMesa, setErrorDecisionesMesa] = useState('');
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

  const [solicitudProcedencia, setSolicitudProcedencia] = useState('');
  const [solicitudIdSuna, setSolicitudIdSuna] = useState('');
  const [solicitudFechaIngreso, setSolicitudFechaIngreso] = useState('');
  const [solicitudEstablecimiento, setSolicitudEstablecimiento] = useState('');
  const [solicitudSolicitante, setSolicitudSolicitante] = useState('');
  const [solicitudMotivo, setSolicitudMotivo] = useState('');
  const [solicitudPrioridad, setSolicitudPrioridad] = useState('');

  const [numeroInterno, setNumeroInterno] = useState('');
  const [numeroGdeba, setNumeroGdeba] = useState('');
  const [idSuna, setIdSuna] = useState('45872');
  const [establecimiento, setEstablecimiento] = useState('EP N° 2');
  const [objeto, setObjeto] = useState('Recambio total de cañerías de agua fría');

  useEffect(() => { void obtenerSesion().then(setUsuarioSesion); }, []);

  const [archivoOP, setArchivoOP] = useState<File | null>(null);
  const [subiendoOP, setSubiendoOP] = useState(false);
  const [archivoDoc, setArchivoDoc] = useState<File | null>(null);
  const [tipoDoc, setTipoDoc] = useState('FACTURA');
  const [motivoObservacion, setMotivoObservacion] = useState('');

  useEffect(() => {
    const vigentes = contrataciones.filter((item) => item.estado === 'VIGENTE');
    if (vigentes.length === 1) setContratacionOPSeleccionada(vigentes[0].id);
    else if (!vigentes.some((item) => item.id === contratacionOPSeleccionada)) setContratacionOPSeleccionada('');
  }, [contrataciones, contratacionOPSeleccionada]);

  const datosMesa = useMemo(() => {
    const solicitudesConDecision = new Set(
      decisionesMesa.map((decision) => decision.solicitud_intervencion_id),
    );
    const solicitudesPorDecidir = solicitudes.filter(
      (solicitud) => !solicitudesConDecision.has(solicitud.id_solicitud),
    );
    const expedientesEnTramite = expedientes.filter(
      (expediente) => expediente.estado !== 'ARCHIVADO',
    );
    const esperandoValidacion = expedientes.filter((expediente) => [
      'COMPLETAR_VALIDACION',
      'REVALIDAR_EXPEDIENTE',
    ].includes(proximasAcciones[expediente.id]?.codigo));
    const disposicionesPorEmitir = expedientes.filter(
      (expediente) => proximasAcciones[expediente.id]?.codigo === 'PREPARAR_DISPOSICION',
    );
    const firmasPendientes = expedientes.filter((expediente) => [
      'REGISTRAR_FORMALIZACION',
      'REGISTRAR_FIRMA_LEGACY',
    ].includes(proximasAcciones[expediente.id]?.codigo));
    const archivosPendientes = expedientes.filter(
      (expediente) => proximasAcciones[expediente.id]?.codigo === 'ARCHIVAR_EXPEDIENTE',
    );

    return {
      solicitudesPorDecidir,
      expedientesEnTramite,
      esperandoValidacion,
      disposicionesPorEmitir,
      firmasPendientes,
      archivosPendientes,
    };
  }, [solicitudes, expedientes, decisionesMesa, proximasAcciones]);

  const solicitudesRecientesMesa = useMemo(
    () => [...solicitudes]
      .sort((a, b) => b.fecha_ingreso.localeCompare(a.fecha_ingreso))
      .slice(0, 5),
    [solicitudes],
  );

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
    setCargandoDecisionesMesa(true);
    setErrorDecisionesMesa('');

    try {
      const res = await fetch(`${API_URL}/decisiones`);
      if (!res.ok) {
        setDecisionesMesa([]);
        setErrorDecisionesMesa('No fue posible recuperar las decisiones administrativas.');
        return;
      }
      const disponibles = await res.json();
      if (!Array.isArray(disponibles)) {
        throw new Error('Respuesta inesperada al consultar decisiones.');
      }
      setDecisionesMesa(disponibles);
    } catch {
      setDecisionesMesa([]);
      setErrorDecisionesMesa('No fue posible recuperar las decisiones administrativas.');
    } finally {
      setCargandoDecisionesMesa(false);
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
    await Promise.all([
      cargarDecisiones(solicitud.id_solicitud),
      cargarTimelineSolicitud(solicitud.id_solicitud),
    ]);
  }

  async function abrirSolicitudDesdeBandeja(
    solicitud: SolicitudIntervencion,
  ) {
    await seleccionarSolicitud(solicitud);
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
      const ejercicio = new Date().getFullYear();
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
      const res = await fetch(`${API_URL}/solicitudes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero_solicitud: numeroSolicitud,
          procedencia: solicitudProcedencia,
          id_suna: solicitudIdSuna || null,
          fecha_ingreso: solicitudFechaIngreso,
          establecimiento: solicitudEstablecimiento,
          solicitante: solicitudSolicitante,
          motivo: solicitudMotivo,
          prioridad: solicitudPrioridad,
        }),
      });

      if (!res.ok) {
        setErrorSolicitudes(await obtenerMensajeError(res));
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

  async function cargarDisposicionEmitida(expediente: Expediente, solicitud: number, docsPromise: Promise<Documento[] | null>) {
    setErrorDisposicionEmitida('');
    setCargandoDisposicionEmitida(true);
    try {
      const docs = await docsPromise;
      if (solicitud !== solicitudDetalleActual.current) return;
      if (docs) {
        const ops = docs.filter((documento) => documento.tipo === 'OP' && documento.estado_op !== 'INVALIDADA');
        if (ops.length > 0) {
          const emitidas = (await Promise.all(ops.map((op) => obtenerDisposicionOP(expediente.id, op.id))))
            .filter((item): item is NonNullable<typeof item> => item !== null);
          if (solicitud !== solicitudDetalleActual.current) return;
          setDisposicionesEmitidas(emitidas);
          setDisposicionEmitidaDetalle((actual) => (
            emitidas.find((item) => item.id_disposicion === actual?.id_disposicion)
            ?? (emitidas.length === 1 ? emitidas[0] : null)
          ));
          return;
        }
      }
      if (!['DISPOSICION_EMITIDA', 'FIRMADO', 'ARCHIVADO'].includes(expediente.estado)) return;
      const res = await fetch(`${API_URL}/expedientes/${expediente.id}/disposicion`);
      if (solicitud !== solicitudDetalleActual.current) return;
      if (res.status === 404) {
        setErrorDisposicionEmitida('La Disposición emitida no pudo recuperarse.');
        return;
      }
      if (res.status === 409) {
        setErrorDisposicionEmitida('La consulta singular es ambigua. Consulte las Disposiciones asociadas a cada OP.');
        return;
      }
      if (!res.ok) {
        const error = await obtenerMensajeError(res);
        if (solicitud === solicitudDetalleActual.current) setErrorDisposicionEmitida(error);
        return;
      }
      const emitida: DisposicionEmitida = await res.json();
      if (solicitud !== solicitudDetalleActual.current) return;
      setDisposicionEmitidaDetalle(emitida);
      setDisposicionesEmitidas([emitida]);
    } catch {
      if (solicitud === solicitudDetalleActual.current) {
        setErrorDisposicionEmitida('No se pudo conectar con el backend para recuperar la Disposición emitida.');
      }
    } finally {
      if (solicitud === solicitudDetalleActual.current) {
        setCargandoDisposicionEmitida(false);
      }
    }
  }

  async function cargarDetalle(expediente: Expediente) {
    expedienteDetalleActual.current = expediente.id;
    setPantalla('detalle');
    setTabDetalle('workflow');
    setDocumentos([]);
    setContrataciones([]);
    setTimeline([]);
    setMensajeFirma(null);
    setMensaje('');
    setAnalisis(null);
    setErrorAnalisis('');
    setCargandoAnalisis(false);
    setSolicitudOrigenExpediente(null);
    setDecisionOrigenExpediente(null);
    setDisposicionEmitidaDetalle(null);
    setDisposicionesEmitidas([]);
    setOPInvalidacionActiva(null);
    setMotivoInvalidacionOP('');
    setConfirmarInvalidacionOP(false);
    setArchivoOP(null);
    setArchivoDoc(null);
    setContratacionOPSeleccionada('');
    setEdicionNumeros(null);
    setValidacion(null);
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
    const disposicionEmitidaPromise = cargarDisposicionEmitida(expediente, solicitudDetalle, documentosPromise);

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
            'No fue posible recuperar el análisis vigente de la Orden de Pago.',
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
    setEdicionNumeros({ interno: seleccionado.numero_interno, gdeba: seleccionado.numero_gdeba || '' });
  }

  async function guardarNumeros() {
    if (!seleccionado || !edicionNumeros || !puedeEditarNumeros || guardandoNumeros) return;
    setGuardandoNumeros(true);
    setErrorNumeros('');
    try {
      const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/datos-administrativos`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero_interno: edicionNumeros.interno, numero_gdeba: edicionNumeros.gdeba }),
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

  function abrirDocumentos() {
    setTabDetalle('documentos');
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
      body: JSON.stringify({ numero_interno: numeroInterno, numero_gdeba: numeroGdeba || null, id_suna: idSuna, establecimiento, objeto, contrataciones: contratacionesAlta }),
    });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }

    const creado = await res.json();
    setContratacionesAlta([]);
    await cargarDetalle(creado);
    avisar(`Expediente ${creado.numero_interno} creado correctamente.`, 'ok');
  }

  async function subirOP() {
    if (subiendoOP || !validacionAdministrativaCompleta) return;
    if (!seleccionado || !archivoOP) {
      avisar('Seleccioná un archivo PDF de Orden de Pago.', 'error');
      return;
    }

    const contratosVigentes = contrataciones.filter((contratacion) => contratacion.estado === 'VIGENTE');
    if (contrataciones.length > 0 && !contratacionOPSeleccionada) {
      avisar('Seleccioná la contratación a la que corresponde esta OP.', 'error');
      return;
    }
    if (contrataciones.length > 0 && contratosVigentes.length === 0) {
      avisar('No hay contrataciones vigentes para asociar nuevas OP.', 'error');
      return;
    }
    if (contrataciones.length === 0) {
      avisar('Registrá primero la regularización contractual antes de incorporar una nueva OP.', 'error');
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
      avisar('No se pudo confirmar la carga de la OP. Volvé a consultar el expediente.', 'error');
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
    setContratacionOPSeleccionada('');
    avisar('Orden de Pago cargada. Revalidá el expediente antes de emitir una disposición.', 'ok');
  }

  async function subirDocumento() {
    if (!seleccionado || !archivoDoc) {
      avisar('Seleccioná un documento.', 'error');
      return;
    }

    const form = new FormData();
    form.append('tipo', tipoDoc);
    form.append('file', archivoDoc);

    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/documentos/upload`, { method: 'POST', body: form });
    if (expedienteDetalleActual.current !== seleccionado.id) return;

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }

    setArchivoDoc(null);
    avisar('Documento cargado correctamente.', 'ok');
  }

  async function invalidarOrdenPago(documentoId: string) {
    if (!seleccionado || !motivoInvalidacionOP.trim() || !confirmarInvalidacionOP) {
      avisar('Ingresá el motivo y confirmá expresamente la invalidación.', 'error');
      return;
    }
    try {
      await invalidarOP(documentoId, motivoInvalidacionOP.trim());
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      setOPInvalidacionActiva(null);
      setMotivoInvalidacionOP('');
      setConfirmarInvalidacionOP(false);
      avisar('La OP quedó invalidada y se conserva en el historial.', 'ok');
    } catch (error) {
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      avisar(error instanceof Error ? error.message : 'No fue posible invalidar la OP.', 'error');
    }
  }

  async function prepararInvalidacionOP(documentoId: string) {
    if (!seleccionado) return;
    try {
      const disposicion = await obtenerDisposicionOP(seleccionado.id, documentoId);
      if (expedienteDetalleActual.current !== seleccionado.id) return;
      if (disposicion) {
        avisar('La OP tiene una Disposición emitida o formalizada. Requiere un procedimiento administrativo específico y no admite invalidación ordinaria.', 'error');
        return;
      }
      setOPInvalidacionActiva(documentoId);
      setMotivoInvalidacionOP('');
      setConfirmarInvalidacionOP(false);
    } catch (error) {
      avisar(error instanceof Error ? error.message : 'No fue posible comprobar si la OP tiene Disposición.', 'error');
    }
  }

  async function analizarOP() {
    if (!seleccionado) return;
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
        'La Orden de Pago fue incorporada al expediente, pero no fue posible '
          + 'extraer la información necesaria para generar la disposición.',
        'error',
      );
      return;
    }

    avisar(data.op_detectada ? 'Orden de Pago analizada correctamente.' : 'No se encontró OP cargada para analizar.', data.op_detectada ? 'ok' : 'error');
  }

  async function consultarValidacion(mostrarPestana = true) {
    if (!seleccionado) return;
    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/validacion`);
    if (expedienteDetalleActual.current !== seleccionado.id) return;
    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }
    const controles = await res.json();
    if (expedienteDetalleActual.current !== seleccionado.id) return;
    setValidacion(controles);
    if (mostrarPestana) setTabDetalle('validacion');
  }

  async function cargarChecklistFisico() {
    if (!seleccionado) return;
    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/checklist-fisico`);
    if (res.ok) {
      const data = await res.json();
      if (data) setChecklistFisico(data);
    }
    setMostrarChecklistFisico(true);
  }

  async function guardarChecklistFisico() {
    if (!seleccionado) return;

    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/checklist-fisico`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...checklistFisico, usuario: decisionUsuarioRegistrante }),
    });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      return;
    }

    const data = await res.json();
    if (expedienteDetalleActual.current !== seleccionado.id) return;
    setChecklistFisico(data);
    setMostrarChecklistFisico(false);
    avisar('Checklist físico registrado. Consultá si corresponde revalidar el expediente.', 'ok');
    await consultarValidacion(false);
  }

  async function validarExpediente() {
    if (!seleccionado) return;
    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/validar`, { method: 'POST' });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      await consultarValidacion(false);
      return;
    }

    if (expedienteDetalleActual.current !== seleccionado.id) return;
    avisar('Expediente validado correctamente.', 'ok');
  }

  async function validarConObservaciones() {
    if (!seleccionado) return;

    if (motivoObservacion.trim().length < 10) {
      avisar('Ingresá un motivo administrativo de al menos 10 caracteres.', 'error');
      return;
    }

    const res = await fetch(`${API_URL}/expedientes/${seleccionado.id}/validar-con-observaciones`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo: motivoObservacion, usuario: decisionUsuarioRegistrante }),
    });

    if (!res.ok) {
      avisar(await obtenerMensajeError(res), 'error');
      await consultarValidacion(false);
      return;
    }

    if (expedienteDetalleActual.current !== seleccionado.id) return;
    setMotivoObservacion('');
    avisar('Expediente validado con observaciones. La decisión quedó registrada en historial.', 'ok');
  }

  async function descargarDisposicionEmitida() {
    const dispone = disposicionEmitidaDetalle;
    if (!dispone?.ruta_docx?.trim()) {
      setErrorDisposicionEmitida('La Disposición emitida no posee un archivo disponible para descargar.');
      return;
    }
    try {
      await descargarArchivoDisposicion(dispone.id_disposicion, dispone.numero_disposicion);
    } catch (error) {
      if (expedienteDetalleActual.current === dispone.expediente_id) {
        setErrorDisposicionEmitida(error instanceof Error ? error.message : 'No se pudo descargar la disposición.');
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
    cargarExpedientes();
    cargarSolicitudes();
    cargarDecisionesMesa();
    cargarCatalogosIntervencion();
  }, []);

  useEffect(() => {
    return suscribirRefrescoPorMutacion({
      target: window,
      obtenerExpedienteSeleccionado: () => expedienteDetalleActual.current,
      refrescarLista: cargarExpedientes,
      refrescarDetalle: refrescarDetalleActual,
    });
  }, [seleccionado?.id]);

  useEffect(() => {
    setMostrarTextoDisposicionEmitida(false);
  }, [seleccionado?.id]);

  const diag = diagnosticoIA(analisis);
  const comparacion = comparacionDocumental(analisis);
  const confiabilidad = confiabilidadIA(analisis);
  const tieneOP = documentos.some((documento) => documento.tipo === 'OP');
  const documentosOP = documentos.filter((documento) => documento.tipo === 'OP');
  const documentosComplementarios = documentos.filter((documento) => documento.tipo !== 'OP');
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
  const firmaPendiente = disposicionesEmitidas.some(
    (disposicion) => disposicion.estado_formalizacion !== 'FORMALIZADA',
  );
  const validacionAdministrativaCompleta = !subiendoOP && consultaValidacion === 'VIGENTE'
    && Boolean(seleccionado && validacionAdministrativa?.expediente_id === seleccionado.id);
  const opsVigentes = documentosOP.filter((documento) => documento.estado_op !== 'INVALIDADA');
  const disposicionesPorDocumento = new Map(
    disposicionesEmitidas.map((disposicion) => [disposicion.documento_op_id, disposicion]),
  );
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
      texto: 'Contratación vigente asociada a cada OP.',
      accion: 'Completar la contratación y vincular cada OP.',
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
  const preparacionAdministrativaCompleta = controlesPreparacionAdministrativa.every(
    (control) => !control.obligatorio || control.completo,
  );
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

  const estadoOP = opConExtraccionFallida
    ? 'Requiere atención'
    : opConBloqueoDeterministico
      ? 'Bloqueada por controles determinísticos'
    : opAnalizadaCorrectamente
      ? 'Analizada'
      : tieneOP
        ? 'Pendiente de análisis'
        : 'No incorporada';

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
      texto: 'Orden de Pago',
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
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  }

  function navegarAProximaAccion() {
    if (!proximaAccionSeleccionada) return;

    const codigo = proximaAccionSeleccionada.codigo;
    if (codigo === 'CONSULTAR_HISTORIAL') {
      setTabDetalle('historial');
      desplazarABloque('expediente-contenido-operativo');
      return;
    }
    if (codigo === 'COMPLETAR_PREPARACION') {
      desplazarABloque('expediente-preparacion');
      return;
    }
    if (['COMPLETAR_VALIDACION', 'REVALIDAR_EXPEDIENTE'].includes(codigo)) {
      void consultarValidacion().then(() => desplazarABloque('expediente-validacion'));
      return;
    }
    if (codigo === 'SELECCIONAR_PROVEEDOR') {
      desplazarABloque('expediente-proveedor');
      return;
    }
    if ([
      'INCORPORAR_OP',
      'CONTROLAR_PROVEEDOR',
      'REGULARIZAR_PROVEEDOR',
      'REVISAR_DOCUMENTACION_OP',
      'VINCULAR_OP_CONTRATACION',
      'PREPARAR_DISPOSICION',
      'REGISTRAR_FORMALIZACION',
    ].includes(codigo)) {
      setTabDetalle('documentos');
      desplazarABloque(
        proximaAccionSeleccionada.documento_op_id
          ? `documento-${proximaAccionSeleccionada.documento_op_id}`
          : 'expediente-documentos',
      );
      return;
    }
    if (['CERRAR_EXPEDIENTE', 'ARCHIVAR_EXPEDIENTE'].includes(codigo)) {
      desplazarABloque('expediente-finalizacion');
      return;
    }
    if (codigo === 'REGISTRAR_FIRMA_LEGACY') {
      setTabDetalle('workflow');
      desplazarABloque('expediente-actuacion-legacy');
      return;
    }
    setTabDetalle('workflow');
    desplazarABloque('expediente-contenido-operativo');
  }

  const accionPrincipal = (() => {
    if (proximaAccionSeleccionada) {
      return {
        descripcion: proximaAccionSeleccionada.descripcion,
        etiqueta: proximaAccionSeleccionada.etiqueta,
        ejecutar: navegarAProximaAccion,
      };
    }

    if (expedienteTerminal) {
      return {
        descripcion: 'El Expediente está finalizado. Sus actuaciones permanecen disponibles para consulta histórica.',
        etiqueta: 'Consultar historial',
        ejecutar: () => setTabDetalle('historial'),
      };
    }

    if (disposicionEmitida) {
      return {
        descripcion: 'La disposición fue emitida y se encuentra disponible para su descarga.',
        etiqueta: 'Descargar disposición',
        ejecutar: descargarDisposicionEmitida,
      };
    }

    if (opConExtraccionFallida) {
      return {
        descripcion: 'La Orden de Pago fue incorporada, pero requiere revisión antes de continuar.',
        etiqueta: 'Revisar documentación',
        ejecutar: () => setTabDetalle('documentos'),
      };
    }

    if (opAnalizadaCorrectamente) {
      return {
        descripcion: 'Administre el control y la Disposición desde cada Orden de Pago.',
        etiqueta: 'Ver Órdenes de Pago',
        ejecutar: () => setTabDetalle('documentos'),
      };
    }

    if (tieneOP) {
      return {
        descripcion: 'La Orden de Pago fue incorporada y está pendiente de análisis.',
        etiqueta: 'Analizar Orden de Pago',
        ejecutar: analizarOP,
      };
    }

    if (validacionAdministrativaCompleta) {
      return {
        descripcion: 'La validación administrativa está completa. Corresponde incorporar la Orden de Pago.',
        etiqueta: 'Incorporar Orden de Pago',
        ejecutar: () => setTabDetalle('documentos'),
      };
    }

    if (validacion?.estado_general === 'VERDE' && seleccionado?.estado !== 'VALIDADO') {
      return {
        descripcion: 'Los controles están completos. Corresponde validar administrativamente el expediente.',
        etiqueta: 'Validar expediente',
        ejecutar: validarExpediente,
      };
    }

    if (validacion?.estado_general === 'AMARILLO') {
      return {
        descripcion: 'La validación presenta observaciones que deben resolverse o acreditarse.',
        etiqueta: 'Completar checklist físico',
        ejecutar: cargarChecklistFisico,
      };
    }

    return {
      descripcion: 'El expediente requiere completar su validación administrativa.',
      etiqueta: 'Completar validación',
      ejecutar: cargarChecklistFisico,
    };
  })();

  const mesaCargando = cargandoSolicitudes || cargandoExpedientes || cargandoDecisionesMesa;
  const mesaConError = Boolean(errorCargaSolicitudes || errorExpedientes || errorDecisionesMesa);
  const indicadoresMesa = [
    {
      clave: 'solicitudes',
      etiqueta: 'Solicitudes por decidir',
      valor: datosMesa.solicitudesPorDecidir.length,
      icono: <ClipboardList aria-hidden="true" />,
    },
    {
      clave: 'tramite',
      etiqueta: 'Expedientes en trámite',
      valor: datosMesa.expedientesEnTramite.length,
      icono: <FolderOpen aria-hidden="true" />,
    },
    {
      clave: 'validacion',
      etiqueta: 'Esperando validación',
      valor: datosMesa.esperandoValidacion.length,
      icono: <CircleCheck aria-hidden="true" />,
    },
    {
      clave: 'disposicion',
      etiqueta: 'Disposiciones por emitir',
      valor: datosMesa.disposicionesPorEmitir.length,
      icono: <FileSignature aria-hidden="true" />,
    },
    {
      clave: 'firma',
      etiqueta: 'Firmas pendientes',
      valor: datosMesa.firmasPendientes.length,
      icono: <PenLine aria-hidden="true" />,
    },
    {
      clave: 'archivo',
      etiqueta: 'Archivos pendientes',
      valor: datosMesa.archivosPendientes.length,
      icono: <Archive aria-hidden="true" />,
    },
  ];
  const prioridadOrden: Record<string, number> = {
    ALTA: 0,
    MEDIA: 1,
    NORMAL: 2,
    BAJA: 3,
  };
  const trabajoPendiente: TrabajoMesa[] = [
    ...datosMesa.solicitudesPorDecidir.map((solicitud): TrabajoMesa => ({
      clave: `solicitud-${solicitud.id_solicitud}`,
      tipo: 'Solicitud',
      identificador: solicitud.numero_solicitud || 'Sin número',
      establecimiento: solicitud.establecimiento || 'No disponible',
      asunto: solicitud.motivo || 'Sin motivo informado',
      estado: 'Sin decisión registrada',
      accion: 'Registrar decisión',
      prioridad: solicitud.prioridad || undefined,
      fecha: solicitud.fecha_ingreso,
      abrir: () => abrirSolicitudDesdeBandeja(solicitud),
    })),
    ...datosMesa.expedientesEnTramite.map((expediente): TrabajoMesa => ({
      clave: `expediente-${expediente.id}`,
      tipo: 'Expediente',
      identificador: expediente.numero_interno,
      establecimiento: expediente.establecimiento || 'No disponible',
      asunto: expediente.objeto || expediente.tipo_tramite,
      estado: etiquetaEstado(expediente.estado),
      accion: proximasAcciones[expediente.id]?.etiqueta || 'Consultar expediente',
      fecha: expediente.creado,
      abrir: () => cargarDetalle(expediente),
    })),
  ].sort((a, b) => {
    const prioridadA = prioridadOrden[a.prioridad || ''] ?? 4;
    const prioridadB = prioridadOrden[b.prioridad || ''] ?? 4;
    if (prioridadA !== prioridadB) return prioridadA - prioridadB;
    if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
    return a.identificador.localeCompare(b.identificador);
  });
  const gruposTrabajoPendiente = [
    {
      clave: 'solicitudes',
      titulo: 'Solicitudes',
      items: trabajoPendiente.filter((trabajo) => trabajo.tipo === 'Solicitud'),
    },
    {
      clave: 'expedientes',
      titulo: 'Expedientes',
      items: trabajoPendiente.filter((trabajo) => trabajo.tipo === 'Expediente'),
    },
  ].filter((grupo) => grupo.items.length > 0);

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
              alt="Consejo Escolar General Alvarado"
            />
            <span>Secretaría Técnica</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          <button className={pantalla === 'inicio' ? 'active' : ''} onClick={() => setPantalla('inicio')}><LayoutDashboard aria-hidden="true" />Mesa de Control</button>
          <button className={pantalla === 'expedientes' ? 'active' : ''} onClick={() => setPantalla('expedientes')}><FolderOpen aria-hidden="true" />Expedientes</button>
          <button className={pantalla === 'solicitudes' ? 'active' : ''} onClick={abrirSolicitudes}><ClipboardList aria-hidden="true" />Solicitudes de Intervención</button>
          <button><Landmark aria-hidden="true" />Fondo Compensador</button>
          <button><Building2 aria-hidden="true" />SAE</button>
          <button><Building2 aria-hidden="true" />Infraestructura</button>
          <button><Bus aria-hidden="true" />Transporte</button>
          <button className={pantalla === 'administracion' ? 'active' : ''} onClick={() => setPantalla('administracion')}><Settings aria-hidden="true" />Administración</button>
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
          <div className="institutional-context">
            <strong>Secretaría Técnica</strong>
            <span>Consejo Escolar General Alvarado</span>
          </div>
        </header>
        )}

        {mensaje && <div className={`notice ${mensajeTipo}`}>{mensaje}</div>}

        {pantalla === 'inicio' && (
          <div className="control-desk">
            {mesaCargando && <div className="notice info">Cargando trabajo operativo...</div>}
            {!mesaCargando && mesaConError && (
              <div className="notice error">No fue posible recuperar toda la información de la Mesa de Control.</div>
            )}

            <section className="control-indicators" aria-label="Indicadores operativos">
              {indicadoresMesa.map((indicador) => (
                <article className="control-indicator" key={indicador.clave}>
                  <span className="control-indicator-icon">{indicador.icono}</span>
                  <div>
                    <strong>{mesaCargando ? 'Cargando' : mesaConError ? 'No disponible' : indicador.valor}</strong>
                    <p>{indicador.etiqueta}</p>
                  </div>
                </article>
              ))}
            </section>

            <section className="control-main-grid">
              <div className="card control-work-card">
                <div className="card-title">
                  <div><span className="eyebrow">Operación diaria</span><h3>Trabajo pendiente</h3></div>
                  {!mesaCargando && !mesaConError && <span className="badge blue">{trabajoPendiente.length} tareas</span>}
                </div>
                {mesaCargando ? (
                  <p className="empty">Recuperando tareas pendientes...</p>
                ) : mesaConError ? (
                  <p className="empty">El trabajo pendiente no está disponible hasta completar la carga.</p>
                ) : trabajoPendiente.length === 0 ? (
                  <p className="empty">No existen actuaciones pendientes con los estados disponibles.</p>
                ) : (
                  <div className="control-work-groups">
                    {gruposTrabajoPendiente.map((grupo) => (
                      <section className="control-work-group" key={grupo.clave} aria-labelledby={`trabajo-${grupo.clave}`}>
                        <div className="control-work-group-title">
                          <h4 id={`trabajo-${grupo.clave}`}>{grupo.titulo}</h4>
                          <span>{grupo.items.length}</span>
                        </div>
                        <div className="control-work-list">
                          {grupo.items.map((trabajo) => (
                            <article className="control-work-item" key={trabajo.clave}>
                              <div className="control-work-kind">
                                {trabajo.tipo === 'Solicitud' ? <ClipboardList aria-hidden="true" /> : <FolderOpen aria-hidden="true" />}
                                <span>{trabajo.tipo}</span>
                              </div>
                              <div className="control-work-body">
                                <strong>{trabajo.identificador}</strong>
                                <p>{trabajo.establecimiento}</p>
                                <small>{trabajo.asunto}</small>
                              </div>
                              <div className="control-work-status">
                                <span>{trabajo.estado}</span>
                                <strong>{trabajo.accion}</strong>
                                {trabajo.prioridad && <small>Prioridad {trabajo.prioridad}</small>}
                              </div>
                              <button className="small-button" type="button" onClick={trabajo.abrir}>Abrir</button>
                            </article>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>

              <aside className="card control-quick-access">
                <span className="eyebrow">Navegación</span>
                <h3>Accesos rápidos</h3>
                <button type="button" onClick={abrirNuevaSolicitud}><ClipboardList aria-hidden="true" />Nueva Solicitud</button>
                <button type="button" onClick={abrirSolicitudes}><Search aria-hidden="true" />Buscar Solicitud</button>
                <button type="button" onClick={() => setPantalla('expedientes')}><Search aria-hidden="true" />Buscar Expediente</button>
                <button type="button" onClick={() => setPantalla('administracion')}><Landmark aria-hidden="true" />Configuración UC</button>
                <button type="button" onClick={() => setPantalla('administracion')}><Settings aria-hidden="true" />Administración</button>
              </aside>
            </section>

            <section className="control-secondary-grid">
              <div className="card control-recent-card">
                <div className="card-title">
                  <div><span className="eyebrow">Información disponible</span><h3>Solicitudes recientes</h3></div>
                  <button className="link" type="button" onClick={abrirSolicitudes}>Ver Solicitudes</button>
                </div>
                {cargandoSolicitudes ? (
                  <p className="empty">Cargando Solicitudes...</p>
                ) : errorCargaSolicitudes ? (
                  <p className="empty">Las Solicitudes recientes no están disponibles.</p>
                ) : solicitudesRecientesMesa.length === 0 ? (
                  <p className="empty">No existen Solicitudes registradas.</p>
                ) : (
                  <div className="control-recent-list">
                    {solicitudesRecientesMesa.map((solicitud) => (
                      <button type="button" key={solicitud.id_solicitud} onClick={() => abrirSolicitudDesdeBandeja(solicitud)}>
                        <span><strong>{solicitud.numero_solicitud || 'Sin número'}</strong>{solicitud.establecimiento}</span>
                        <time dateTime={solicitud.fecha_ingreso}>{formatearFechaArgentina(solicitud.fecha_ingreso)}</time>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <aside className="card control-system-status">
                <span className="eyebrow">Contexto institucional</span>
                <h3>Estado del sistema</h3>
                <dl>
                  <div><dt>Sistema</dt><dd>SIGD-ST</dd></div>
                  <div><dt>Fondo activo</dt><dd>Fondo Compensador</dd></div>
                  <div><dt>Versión</dt><dd>v1.0.0</dd></div>
                </dl>
              </aside>
            </section>
          </div>
        )}

        {pantalla === 'nuevo' && (
          <section className="card form-card">
            <button className="secondary" type="button" onClick={abrirSolicitudes}>
              <ArrowLeft aria-hidden="true" /> Volver a Solicitudes
            </button>
            <h3>Datos iniciales del expediente</h3>
            <label>Tipo de trámite</label>
            <select defaultValue="FONDO_COMPENSADOR">
              <option value="FONDO_COMPENSADOR">Fondo Compensador</option>
              <option value="SAE" disabled>SAE (no disponible)</option>
              <option value="INFRAESTRUCTURA" disabled>Infraestructura (no disponible)</option>
            </select>

            <label>Expediente interno</label>
            <input value={numeroInterno} onChange={(e) => setNumeroInterno(e.target.value)} />

            <label>Expediente GDEBA</label>
            <input value={numeroGdeba} onChange={(e) => setNumeroGdeba(e.target.value)} />

            <label>ID SUNA</label>
            <input value={idSuna} onChange={(e) => setIdSuna(e.target.value)} />

            <label>Establecimiento</label>
            <input value={establecimiento} onChange={(e) => setEstablecimiento(e.target.value)} />

            <label>Objeto</label>
            <textarea value={objeto} onChange={(e) => setObjeto(e.target.value)} />

            <ContratacionesAltaTable value={contratacionesAlta} onChange={setContratacionesAlta} />

            <button className="primary" onClick={crearExpediente} disabled={contratacionesAlta.length === 0}>Crear expediente</button>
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

                <label>Número de solicitud</label>
                <p className="muted">
                  Se asignará automáticamente al registrar la Solicitud
                </p>

                <label>Procedencia</label>
                <select
                  value={solicitudProcedencia}
                  onChange={(e) => setSolicitudProcedencia(e.target.value)}
                >
                  <option value="">Seleccionar procedencia</option>
                  {procedenciasDisponibles.map((procedencia) => (
                    <option key={procedencia} value={procedencia}>
                      {procedencia}
                    </option>
                  ))}
                </select>

                <label>ID SUNA</label>
                <input
                  value={solicitudIdSuna}
                  onChange={(e) => setSolicitudIdSuna(e.target.value)}
                  placeholder="Obligatorio cuando la procedencia es SUNA"
                />

                <label>Fecha de ingreso</label>
                <input
                  type="date"
                  value={solicitudFechaIngreso}
                  onChange={(e) => setSolicitudFechaIngreso(e.target.value)}
                />

                <label>Establecimiento</label>
                <input
                  value={solicitudEstablecimiento}
                  onChange={(e) => setSolicitudEstablecimiento(e.target.value)}
                />

                <label>Solicitante</label>
                <input
                  value={solicitudSolicitante}
                  onChange={(e) => setSolicitudSolicitante(e.target.value)}
                />

                <label>Motivo</label>
                <textarea
                  value={solicitudMotivo}
                  onChange={(e) => setSolicitudMotivo(e.target.value)}
                />

                <label>Prioridad</label>
                <input
                  value={solicitudPrioridad}
                  onChange={(e) => setSolicitudPrioridad(e.target.value)}
                />

                <div className="actions">
                  <button
                    className="secondary"
                    type="button"
                    onClick={cancelarNuevaSolicitud}
                    disabled={guardandoSolicitud}
                  >
                    Cancelar
                  </button>
                  <button className="primary" type="submit" disabled={guardandoSolicitud}>
                    {guardandoSolicitud ? 'Registrando...' : 'Registrar solicitud'}
                  </button>
                </div>
              </form>
              </div>
            </div>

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
                  <button className="secondary" type="button" onClick={volverASolicitudes}>
                    <ArrowLeft aria-hidden="true" /> Volver a Solicitudes
                  </button>
                  <h3>Gestión de la Solicitud</h3>
                  <button className="secondary" type="button" disabled>
                    Acciones
                  </button>
                </div>

                <section className="card solicitud-case-header">
                  <div className="solicitud-case-title">
                    <span className="eyebrow">Número de Solicitud</span>
                    <h3>{solicitudSeleccionada.numero_solicitud}</h3>
                  </div>
                  <div className="solicitud-case-id-suna">
                    <span>ID SUNA</span>
                    <strong>{solicitudSeleccionada.id_suna || 'No disponible'}</strong>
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
                      <section className="subcard solicitud-analysis-block">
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
                                  {fondosIntervinientesDisponibles.map((fondo) => (
                                    <option key={fondo} value={fondo}>
                                      {etiquetaFondoInterviniente(fondo)}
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

                                            <ContratacionesAltaTable value={contratacionesDecision} onChange={setContratacionesDecision} compact />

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
          <section className="expediente-page">
            {errorCargaDetalle && <div className="notice error" role="alert">{errorCargaDetalle}</div>}
            <div className="expediente-header">
              <div className="expediente-identity">
                <span className="eyebrow">Expediente</span>
                <h2>{seleccionado.numero_interno.trim() || 'Sin número interno asignado'}</h2>
                {puedeEditarNumeros && (
                  <button type="button" className="secondary" onClick={abrirEdicionNumeros}>Editar datos administrativos</button>
                )}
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
                      {errorNumeros && <p role="alert">{errorNumeros}</p>}
                      <div className="modal-datos-acciones">
                        <button type="button" className="secondary" disabled={guardandoNumeros} onClick={() => setEdicionNumeros(null)}>Cancelar</button>
                        <button type="submit" disabled={guardandoNumeros}>{guardandoNumeros ? 'Guardando…' : 'Guardar'}</button>
                      </div>
                    </form>
                  </dialog>
                )}
                <div className="expediente-header-facts">
                  <span><strong>GDEBA</strong> {seleccionado.numero_gdeba || 'No informado'}</span>
                  <span>
                    <strong>Establecimiento</strong>{' '}
                    {solicitudOrigenExpediente?.establecimiento
                      || seleccionado.establecimiento
                      || 'No disponible'}
                  </span>
                </div>
              </div>

              <div className="expediente-header-status">
                {circuitoLegacy && (
                  <span className="badge gray">Circuito histórico / legacy</span>
                )}
                <span className={estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).clase}>
                  {estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).texto}
                </span>
                {!seleccionado.numero_interno.trim() && !expedienteTerminal && (
                  <div className="notice warning">
                    Falta el número interno para validar administrativamente el expediente.
                    {puedeEditarNumeros && (
                      <button type="button" className="secondary" onClick={abrirEdicionNumeros}>Completar número interno</button>
                    )}
                  </div>
                )}
                <div>
                  <span>Fondo Interviniente</span>
                  <strong>
                    {fondoIntervinienteExpediente
                      ? etiquetaFondoInterviniente(fondoIntervinienteExpediente)
                      : 'No disponible'}
                  </strong>
                </div>
              </div>

              <section className="expediente-primary-action" aria-label="Próxima acción del Expediente">
                <span className="eyebrow">
                  {expedienteTerminal && proximaAccionSeleccionada?.codigo === 'CONSULTAR_HISTORIAL'
                    ? 'Modo consulta'
                    : 'Próxima acción'}
                </span>
                <strong>{accionPrincipal.etiqueta}</strong>
                {proximaAccionSeleccionada?.documento_op_id && (
                  <span className="badge blue">OP {proximaAccionSeleccionada.documento_op_id}</span>
                )}
                <p>{accionPrincipal.descripcion}</p>
                <button className="primary" type="button" onClick={accionPrincipal.ejecutar}>
                  {expedienteArchivado ? 'Consultar historial' : 'Ir al bloque correspondiente'}
                </button>
              </section>
            </div>

            <section className="card expediente-origin-section">
              <div className="card-title">
                <h3>Resumen del Expediente</h3>
              </div>
              <div className="expediente-summary-grid">
                <div className="expediente-summary-group">
                  <h4>Origen</h4>
                  <div className="expediente-summary-primary">
                    <span>Solicitud</span>
                    <strong>{solicitudOrigenExpediente?.numero_solicitud || (expedienteDeOrigenManual ? 'No aplica · ingreso manual' : 'No disponible')}</strong>
                  </div>
                  <div>
                    <span>ID SUNA</span>
                    <strong>{solicitudOrigenExpediente?.id_suna || seleccionado.id_suna || (expedienteDeOrigenManual ? 'No informado' : 'No disponible')}</strong>
                  </div>
                </div>

                <div className="expediente-summary-group">
                  <h4>Intervención</h4>
                  <div className="expediente-summary-primary">
                    <span>Escuela o establecimiento</span>
                    <strong>
                      {solicitudOrigenExpediente?.establecimiento
                        || seleccionado.establecimiento
                        || 'No disponible'}
                    </strong>
                  </div>
                  <div>
                    <span>Objeto</span>
                    <strong>{seleccionado.objeto || 'No disponible'}</strong>
                  </div>
                </div>

                <div className="expediente-summary-group">
                  <h4>Decisión</h4>
                  <div className="expediente-summary-primary">
                    <span>Resultado</span>
                    <strong>{decisionOrigenExpediente?.resultado || (expedienteDeOrigenManual ? 'No aplica · ingreso manual' : 'No disponible')}</strong>
                  </div>
                  <div>
                    <span>Autoridad</span>
                    <strong>{decisionOrigenExpediente?.autoridad_decisora || (expedienteDeOrigenManual ? 'No aplica · ingreso manual' : 'No disponible')}</strong>
                  </div>
                  <div>
                    <span>Fecha</span>
                    <strong>{decisionOrigenExpediente?.fecha_decision ? formatearFechaArgentina(decisionOrigenExpediente.fecha_decision) : (expedienteDeOrigenManual ? 'No aplica · ingreso manual' : 'No disponible')}</strong>
                  </div>
                </div>

                <div className="expediente-summary-group">
                  <h4>Administración</h4>
                  <div>
                    <span>Fondo Interviniente</span>
                    <strong>
                      {fondoIntervinienteExpediente
                        ? `${etiquetaFondoInterviniente(fondoIntervinienteExpediente)}${!decisionOrigenExpediente && fondoIntervinienteExpediente === 'FONDO_COMPENSADOR' ? ' (derivado del tipo de trámite)' : ''}`
                        : 'No disponible'}
                    </strong>
                  </div>
                  <div>
                    <span>Tipo de trámite</span>
                    <strong>
                      {seleccionado.tipo_tramite === 'FONDO_COMPENSADOR'
                        ? 'Fondo Compensador'
                        : seleccionado.tipo_tramite || 'No disponible'}
                    </strong>
                  </div>
                  <div>
                    <span>Número GDEBA</span>
                    <strong>{seleccionado.numero_gdeba || 'No disponible'}</strong>
                  </div>
                </div>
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
              />
            )}
            </div>

            {seleccionado.tipo_tramite === 'FONDO_COMPENSADOR' && <ControlEconomicoContractual
              key={seleccionado.id}
              revision={revisionDetalle}
              expedienteId={seleccionado.id}
              estadoExpediente={seleccionado.estado}
              contratos={contrataciones}
            />}

            {!circuitoLegacy && seleccionado.solicitud_intervencion_id && <div id="expediente-proveedor" className="expediente-scroll-target"><ProveedorActualCard
                expedienteId={seleccionado.id}
                seleccionadoPor={decisionUsuarioRegistrante}
                revisionProveedor={revisionDetalle}
                soloLectura={expedienteTerminal}
              /></div>}

            {!circuitoLegacy && !expedienteTerminal && <section
              id="expediente-preparacion"
              className={`card administrative-preparation ${
                preparacionAdministrativaCompleta ? 'complete' : ''
              }`}
            >
              <div className="card-title">
                <h3>Preparación Administrativa</h3>
                <span className="muted">
                  {controlesPreparacionPendientes.length === 0
                    ? 'Completa'
                    : `${controlesPreparacionPendientes.length} pendiente${
                      controlesPreparacionPendientes.length === 1 ? '' : 's'
                    }`}
                </span>
              </div>
              <div className="administrative-preparation-grid">
                {controlesPreparacionAdministrativa.map((control) => (
                  <div className="administrative-preparation-item" key={control.texto}>
                    <span aria-hidden="true">{control.completo ? <CircleCheck /> : <Circle />}</span>
                    <span>{control.texto.replace(/\.$/, '')}</span>
                  </div>
                ))}
              </div>
              <div className="administrative-preparation-legend" aria-label="Referencia de estados">
                <span><Circle aria-hidden="true" /> Pendiente</span>
                <span><CircleCheck aria-hidden="true" /> Completo</span>
              </div>
            </section>}

            {!circuitoLegacy && <div className="workflow-steps" aria-label="Etapas del trámite">
              {workflowSteps.map((etapa) => (
                <div className={`workflow-step ${etapa.estado}`} key={etapa.id}>
                  <span className="workflow-step-number">
                    <IconoEtapaWorkflow id={etapa.id} completada={etapa.estado === 'completed'} />
                  </span>
                  <span>{etapa.texto}</span>
                </div>
              ))}
            </div>}

            {disposicionEmitida && (
              <nav className="workflow-final-navigation" aria-label="Consultas del expediente">
                <button className={tabDetalle === 'workflow' ? 'active' : ''} type="button" onClick={() => setTabDetalle('workflow')}>
                  <CircleDot aria-hidden="true" /> Estado del trámite
                </button>
                <button className={tabDetalle === 'documentos' ? 'active' : ''} type="button" onClick={() => { void abrirDocumentos(); }}>
                  <FileText aria-hidden="true" /> Documentos
                </button>
                {!circuitoLegacy && <button className={tabDetalle === 'ia' ? 'active' : ''} type="button" onClick={() => setTabDetalle('ia')}>
                  <ScanSearch aria-hidden="true" /> Análisis
                </button>}
                <button className={tabDetalle === 'historial' ? 'active' : ''} type="button" onClick={() => setTabDetalle('historial')}>
                  <History aria-hidden="true" /> Historial
                </button>
                {!circuitoLegacy && <button className={tabDetalle === 'validacion' ? 'active' : ''} type="button" onClick={() => void consultarValidacion()}>
                  <CircleCheck aria-hidden="true" /> Validación
                </button>}
                {solicitudOrigenExpediente && (
                  <button type="button" onClick={abrirSolicitudOrigen}>
                    <ExternalLink aria-hidden="true" /> Abrir Solicitud
                  </button>
                )}
              </nav>
            )}

            <div id="expediente-contenido-operativo" className={`workflow-layout ${disposicionEmitida ? 'final-state' : ''}`}>
              <section className="expediente-main">
                {tabDetalle === 'workflow' && (
                  <>
                  <div className="card">
                    <div className="card-title">
                      <div>
                        <span className="eyebrow">Etapa actual</span>
                        <h3>
                          {etapaWorkflow === 'validacion'
                            ? 'Validación administrativa'
                            : etapaWorkflow === 'op'
                              ? 'Orden de Pago'
                              : etapaWorkflow === 'disposicion'
                                ? 'Disposición'
                                : etapaWorkflow === 'archivo'
                                  ? 'Archivo'
                                  : 'Formalización'}
                        </h3>
                      </div>
                      {opConExtraccionFallida && <span className="badge red">Requiere atención</span>}
                    </div>

                    <div className="workflow-active-status">
                      {etapaWorkflow === 'validacion' && (
                        <article>
                        <span>Validación administrativa</span>
                        <strong>
                          {textoValidacionAdministrativa[consultaValidacion]}
                        </strong>
                        </article>
                      )}
                      {etapaWorkflow === 'op' && (
                        <article className={opConExtraccionFallida ? 'attention' : ''}>
                          <span>Orden de Pago</span>
                          <strong>{estadoOP}</strong>
                        </article>
                      )}
                      {etapaWorkflow === 'disposicion' && (
                        <article>
                          <span>Disposición</span>
                          <strong>Gestionar por Orden de Pago</strong>
                        </article>
                      )}
                      {etapaWorkflow === 'formalizacion' && (
                        <article>
                          <span>Formalización</span>
                          <strong>{seleccionado.numero_disposicion || 'Disposición emitida'}</strong>
                        </article>
                      )}
                      {etapaWorkflow === 'archivo' && (
                        <article>
                          <span>Archivo</span>
                          <strong>{estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).texto}</strong>
                        </article>
                      )}
                    </div>
                  </div>
                  {disposicionEmitida && (
                    <div id={circuitoLegacy ? 'expediente-actuacion-legacy' : undefined} className="card expediente-scroll-target">
                      <div className="card-title">
                        <div>
                          <span className="eyebrow">Acto administrativo emitido</span>
                          <h3>Disposición</h3>
                        </div>
                        <div className="disposition-issued-actions">
                          <span className="badge green">Emitida</span>
                          <button className="secondary" type="button" onClick={descargarDisposicionEmitida}>
                            <Download aria-hidden="true" /> Descargar Word
                          </button>
                        </div>
                      </div>

                      {cargandoDisposicionEmitida && <p className="muted">Cargando Disposición emitida...</p>}
                      {errorDisposicionEmitida && <div className="notice error">{errorDisposicionEmitida}</div>}

                      {disposicionesEmitidas.length > 1 && <section className="subcard">
                        <h4>Disposiciones asociadas a las Órdenes de Pago</h4>
                        <div className="contract-table-wrap"><table className="contract-table">
                          <thead><tr><th>Disposición</th><th>OP</th><th>Proveedor</th><th>Importe</th><th>Estado</th><th>Fecha</th></tr></thead>
                          <tbody>{disposicionesEmitidas.map((item) => <tr key={item.id_disposicion}>
                            <td>{item.numero_disposicion}</td><td>{normalizarNumeroOP(item.numero_op)}</td><td>{item.proveedor}</td><td>{moneda(item.importe)}</td><td>{item.estado_formalizacion || 'Emitida'}</td><td>{formatearFechaHora(item.fecha_emision)}</td>
                          </tr>)}</tbody>
                        </table></div>
                      </section>}

                      {disposicionesEmitidas.length <= 1 && disposicionEmitidaDetalle && (
                        <>
                          <div className="expediente-summary-grid">
                            <div><span>Número de Disposición</span><strong>{disposicionEmitidaDetalle.numero_disposicion}</strong></div>
                            <div><span>Estado</span><strong>{estadoAdministrativo(seleccionado, validacionAdministrativa, consultaValidacion).texto}</strong></div>
                            <div><span>Expediente</span><strong>{seleccionado.numero_interno}</strong></div>
                            <div><span>OP</span><strong>{normalizarNumeroOP(disposicionEmitidaDetalle.numero_op)}</strong></div>
                            <div><span>Proveedor</span><strong>{disposicionEmitidaDetalle.proveedor}</strong></div>
                            <div><span>Objeto general del expediente</span><strong>{seleccionado.objeto || 'No informado'}</strong></div>
                            {contrataciones.find((contrato) => contrato.id === disposicionEmitidaDetalle.contratacion_id)?.objeto && (
                              <div><span>Objeto de la contratación vinculada</span><strong>{contrataciones.find((contrato) => contrato.id === disposicionEmitidaDetalle.contratacion_id)?.objeto}</strong></div>
                            )}
                            <div><span>Importe</span><strong>{moneda(disposicionEmitidaDetalle.importe)}</strong></div>
                            <div><span>Procedimiento</span><strong>{disposicionEmitidaDetalle.procedimiento_contratacion}</strong></div>
                            <div><span>Norma</span><strong>{disposicionEmitidaDetalle.norma_uc}</strong></div>
                            <div><span>Fecha</span><strong>{formatearFechaHora(disposicionEmitidaDetalle.fecha_emision)}</strong></div>
                          </div>

                          <button
                            className="disposition-collapse-toggle"
                            type="button"
                            aria-expanded={mostrarTextoDisposicionEmitida}
                            onClick={() => setMostrarTextoDisposicionEmitida((visible) => !visible)}
                          >
                            {mostrarTextoDisposicionEmitida ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
                            {mostrarTextoDisposicionEmitida ? 'Ocultar texto completo de la Disposición' : 'Ver texto completo de la Disposición'}
                          </button>

                          {mostrarTextoDisposicionEmitida && (
                            <div className="observation-box disposition-collapsible-content">
                              <h4>Texto emitido</h4>
                              {disposicionEmitidaDetalle.texto_emitido.split('\n').map((linea, indice) => (
                                <p key={`${indice}-${linea}`}>{linea || '\u00a0'}</p>
                              ))}
                            </div>
                          )}

                          {firmaPendiente && !expedienteTerminal && (
                            <div className="form-grid">
                              <label>
                                Fecha de formalización
                                <input
                                  type="date"
                                  value={fechaFirma}
                                  max={new Date().toISOString().slice(0, 10)}
                                  disabled={registrandoFirma}
                                  onChange={(evento) => setFechaFirma(evento.target.value)}
                                />
                              </label>
                              <div className="actions-row">
                                <button
                                  className="primary registrar-firma-button"
                                  type="button"
                                  onClick={registrarFirma}
                                  disabled={registrandoFirma || !fechaFirma || !disposicionEmitidaDetalle}
                                >
                                  <PenLine aria-hidden="true" />
                                  {registrandoFirma ? 'Registrando...' : 'Registrar firma'}
                                </button>
                              </div>
                            </div>
                          )}
                          {mensajeFirma && (
                            <div
                              className={`notice ${mensajeFirma.tipo === 'ok' ? 'success' : 'error'}`}
                              role={mensajeFirma.tipo === 'ok' ? 'status' : 'alert'}
                              aria-live={mensajeFirma.tipo === 'ok' ? 'polite' : 'assertive'}
                            >
                              {mensajeFirma.texto}
                            </div>
                          )}

                          {['FIRMADO', 'ARCHIVADO'].includes(seleccionado?.estado || '') && (
                            <div className="expediente-summary-grid">
                              <div><span>Fecha de firma</span><strong>{seleccionado.fecha_firma ? formatearFecha(seleccionado.fecha_firma) : 'No informada'}</strong></div>
                              <div><span>Usuario de firma</span><strong>{seleccionado.usuario_registro_firma || 'No informado'}</strong></div>
                              {seleccionado.estado === 'ARCHIVADO' && (
                                <>
                                  <div><span>Fecha de archivo</span><strong>{seleccionado.fecha_archivo ? formatearFecha(seleccionado.fecha_archivo) : 'No informada'}</strong></div>
                                  <div><span>Usuario de archivo</span><strong>{seleccionado.usuario_registro_archivo || 'No informado'}</strong></div>
                                </>
                              )}
                            </div>
                          )}

                          {seleccionado?.estado === 'FIRMADO' && (
                            <div className="form-grid">
                              <label>
                                Fecha de archivo
                                <input
                                  type="date"
                                  value={fechaArchivo}
                                  min={seleccionado.fecha_firma || undefined}
                                  max={fechaLocalISO()}
                                  onChange={(evento) => setFechaArchivo(evento.target.value)}
                                />
                              </label>
                              <label>
                                Usuario registrante
                                <input value={usuarioSesion?.nombre || 'Usuario autenticado'} readOnly />
                              </label>
                              <div className="actions-row">
                                <button
                                  onClick={registrarArchivo}
                                  disabled={registrandoArchivo || !fechaArchivo}
                                >
                                  <Archive aria-hidden="true" />
                                  {registrandoArchivo ? 'Archivando...' : 'Archivar expediente'}
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  </>
                )}

                {tabDetalle === 'documentos' && (
                  <div id="expediente-documentos" className="card expediente-scroll-target">
                    <h3>Documentación del expediente</h3>
                    {!circuitoLegacy && !expedienteTerminal && <div className="upload-grid">
                      <div className="upload-box">
                        <strong>Orden de Pago</strong>
                        {validacionAdministrativaCompleta ? (
                          <>
                            {contrataciones.filter((item) => item.estado === 'VIGENTE').length > 0 ? (
                              <>
                                <label>Contratación asociada
                                  <select value={contratacionOPSeleccionada} onChange={(e) => setContratacionOPSeleccionada(e.target.value)} required>
                                    <option value="">Seleccionar contratación</option>
                                    {contrataciones.filter((item) => item.estado === 'VIGENTE').map((item) => <option key={item.id} value={item.id}>{item.proveedor_razon_social} · CUIT {item.proveedor_cuit} · {item.objeto} · {moneda(item.saldo_pendiente)} disponibles</option>)}
                                  </select>
                                </label>
                                {contrataciones.find((item) => item.id === contratacionOPSeleccionada) && (() => {
                                  const contrato = contrataciones.find((item) => item.id === contratacionOPSeleccionada)!;
                                  return <div className="contract-op-selection-summary"><strong>{contrato.proveedor_razon_social}</strong><span>CUIT contratado: {contrato.proveedor_cuit}</span><span>Importe vigente: {moneda(contrato.importe_vigente)}</span><span>OP válidas acumuladas: {moneda(contrato.importe_op_validas)}</span><span>Saldo antes de esta OP: {moneda(contrato.saldo_pendiente)}</span></div>;
                                })()}
                              </>
                            ) : (
                              <div className="notice warning">{contrataciones.length ? 'No hay contrataciones vigentes. No pueden incorporarse OP nuevas.' : 'Regularizá las contrataciones antes de incorporar una nueva OP. Los datos históricos no se infieren desde las OP.'}</div>
                            )}
                            <input type="file" accept=".pdf" disabled={expedienteTerminal} onChange={(e) => setArchivoOP(e.target.files?.[0] || null)} />
                            <button className="secondary" disabled={expedienteTerminal || !contratacionOPSeleccionada || contrataciones.every((item) => item.estado !== 'VIGENTE')} onClick={subirOP}>Cargar OP</button>
                          </>
                        ) : (
                          <p className="blocked-note">
                            {textoValidacionAdministrativa[consultaValidacion]}. {consultaValidacion === 'PENDIENTE' ? 'Validá o revalidá el expediente para incorporar otra OP.' : 'Esperá o volvé a consultar antes de continuar.'}
                          </p>
                        )}
                      </div>
                      <div className="upload-box">
                        <strong>Documento complementario</strong>
                        <select value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)}>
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
                        </select>
                        <input type="file" disabled={expedienteTerminal} onChange={(e) => setArchivoDoc(e.target.files?.[0] || null)} />
                        <button className="secondary" disabled={expedienteTerminal} onClick={subirDocumento}>Cargar documento</button>
                      </div>
                    </div>}

                    <section className="op-circuit-section" aria-labelledby="op-circuit-title">
                      <div className="op-circuit-section-heading">
                        <div>
                          <span className="eyebrow">Circuito por documento</span>
                          <h4 id="op-circuit-title">Órdenes de Pago</h4>
                        </div>
                        <span className="badge blue">
                          {documentosOP.length} OP
                        </span>
                      </div>

                      {documentosOP.length === 0 ? (
                        <p className="empty">No hay Órdenes de Pago incorporadas.</p>
                      ) : (
                        <div className="op-circuit-list">
                          {documentosOP.map((doc, indice) => {
                            const contrato = contrataciones.find((item) => item.id === doc.contratacion_id);
                            const cuitIncompatible = Boolean(doc.cuit_op && contrato
                              && doc.cuit_op.replace(/\D/g, '') !== contrato.proveedor_cuit.replace(/\D/g, ''));
                            const estadoOP = doc.estado_op === 'VIGENTE' && !doc.numero_op
                              ? 'PENDIENTE_IDENTIFICACION' : doc.estado_op;
                            const acto = disposicionesPorDocumento.get(doc.id);
                            const responsable = ['ADMINISTRADOR', 'SECRETARIO_TECNICO'].includes(usuarioSesion?.rol || '');
                            const acciones = accionesOP({
                              terminal: expedienteTerminal, estadoOP, cuitIncompatible,
                              habilitada: false, validacion: consultaValidacion, emitida: Boolean(acto),
                              formalizada: acto?.estado_formalizacion === 'FORMALIZADA', responsable,
                            });
                            return (
                            <article
                              id={`documento-${doc.id}`}
                              className="op-circuit-card expediente-scroll-target"
                              key={doc.id}
                            >
                              <header className="op-circuit-header">
                                <div className="op-circuit-identity">
                                  <span className="eyebrow">Orden de Pago {indice + 1}</span>
                                  <h4>{doc.nombre_archivo}</h4>
                                  {doc.estado_op === 'INVALIDADA' ? <span className="badge red">OP invalidada</span> : <span className="badge green">OP vigente</span>}
                                  <div className="op-circuit-metadata">
                                    <span><strong>Documento</strong> {doc.id}</span>
                                    <span><strong>Cargada</strong> {formatearFechaHora(doc.fecha_carga)}</span>
                                    <span><strong>Tamaño</strong> {bytes(doc.tamano_bytes)}</span>
                                  </div>
                                </div>
                                <div className="op-circuit-document-actions">
                                  <button className="small-button" type="button" onClick={() => void consultarArchivo(doc, 'vista')}>Vista previa</button>
                                  <button className="small-button icon-link" type="button" onClick={() => void consultarArchivo(doc, 'descarga')}><Download aria-hidden="true" />Descargar</button>
                                </div>
                              </header>

                              {!circuitoLegacy && (
                                <div className="op-circuit-stages">
                                  <ControlEconomicoOPCard
                                    key={`${seleccionado.id}:${doc.id}`}
                                    expedienteId={seleccionado.id}
                                    documento={doc}
                                    contrataciones={contrataciones}
                                    soloLectura={expedienteTerminal}
                                    permiteAnalisis={acciones.analizar}
                                    puedeGestionarContratos={usuarioSesion?.rol === 'ADMINISTRADOR' || usuarioSesion?.rol === 'SECRETARIO_TECNICO'}
                                    usuarioAsociacion={timeline.find((evento) => evento.tipo === 'ACTUACION_ADMINISTRATIVA' && evento.documento_op_id === doc.id)?.usuario}
                                    onDocumentoRegistrado={(actualizado) => {
                                      if (expedienteDetalleActual.current !== seleccionado.id || actualizado.id !== doc.id) return;
                                      setDocumentos((actuales) => actuales.map((item) => item.id === doc.id ? { ...item, ...actualizado } : item));
                                    }}
                                  />
                                  {doc.estado_op === 'INVALIDADA' && <div className="notice warning op-invalidation-history"><strong>Motivo:</strong> {doc.motivo_invalidacion_op || 'No informado'} · {doc.invalidada_en ? formatearFechaHoraArgentina(doc.invalidada_en, true) : 'Fecha no informada'} · Usuario {timeline.find((evento) => evento.tipo === 'OP_INVALIDADA' && evento.documento_op_id === doc.id)?.usuario || doc.invalidada_por || 'no informado'}</div>}
                                  {acciones.invalidar && (
                                    <div className="op-invalidation-area">
                                      {opInvalidacionActiva !== doc.id ? <button className="small-button danger-text" type="button" onClick={() => void prepararInvalidacionOP(doc.id)}><CircleX size={15} />Invalidar OP</button> : <div className="contract-inline-editor"><label>Motivo obligatorio<textarea value={motivoInvalidacionOP} onChange={(e) => setMotivoInvalidacionOP(e.target.value)} required maxLength={4000} /></label><label className="checkbox-row"><input type="checkbox" checked={confirmarInvalidacionOP} onChange={(e) => setConfirmarInvalidacionOP(e.target.checked)} /><span>Confirmo que esta OP debe invalidarse y que quedará registrada en el historial.</span></label><div className="actions"><button className="secondary" type="button" onClick={() => setOPInvalidacionActiva(null)}>Cancelar</button><button className="primary" type="button" disabled={!motivoInvalidacionOP.trim() || !confirmarInvalidacionOP} onClick={() => void invalidarOrdenPago(doc.id)}>Confirmar invalidación</button></div></div>}
                                    </div>
                                  )}
                                  <section className="op-circuit-stage">
                                    <div className="op-circuit-stage-label">
                                      <span>1</span>
                                      <strong>Proveedor, control y habilitación</strong>
                                    </div>
                                    <ControlProveedorOPCard
                                      key={`${seleccionado.id}:${doc.id}`}
                                      expedienteId={seleccionado.id}
                                      documentoOpId={doc.id}
                                      nombreArchivo={doc.nombre_archivo}
                                      seleccionadoPor={decisionUsuarioRegistrante}
                                      revisionProveedor={revisionDetalle}
                                      soloLectura={expedienteTerminal}
                                      permiteControl={acciones.controlar}
                                      integradaEnOP
                                    />
                                  </section>
                                  <section className="op-circuit-stage">
                                    <div className="op-circuit-stage-label">
                                      <span>2</span>
                                      <strong>Disposición y formalización</strong>
                                    </div>
                                    <DisposicionOPCard
                                      key={`${seleccionado.id}:${doc.id}`}
                                      expedienteId={seleccionado.id}
                                      documentoOpId={doc.id}
                                      nombreArchivo={doc.nombre_archivo}
                                      revisionProveedor={revisionDetalle}
                                      disposicionActual={acto}
                                      soloLectura={expedienteTerminal}
                                      estadoOP={estadoOP}
                                      cuitIncompatible={cuitIncompatible}
                                      responsable={responsable}
                                      consultaValidacion={subiendoOP ? 'CONSULTANDO' : consultaValidacion}
                                      onConsultarValidacion={() => { void refrescarDetalleActual(); }}
                                      integradaEnOP
                                    />
                                  </section>
                                </div>
                              )}
                            </article>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {documentosComplementarios.length > 0 && (
                      <section className="complementary-documents">
                        <h4>Documentación complementaria</h4>
                      <table>
                        <thead><tr><th>Tipo</th><th>Archivo</th><th>Tamaño</th><th>Fecha</th><th>Acción</th></tr></thead>
                        <tbody>
                          {documentosComplementarios.map(doc => (
                              <tr key={doc.id}>
                                <td><span className="badge blue">{doc.tipo}</span></td>
                                <td>{doc.nombre_archivo}</td>
                                <td>{bytes(doc.tamano_bytes)}</td>
                                <td>{formatearFechaHora(doc.fecha_carga)}</td>
                                <td>
                                  <button className="small-button" type="button" onClick={() => void consultarArchivo(doc, 'vista')}>Vista previa</button>
                                  <button className="small-button icon-link" type="button" onClick={() => void consultarArchivo(doc, 'descarga')}><Download aria-hidden="true" />Descargar</button>
                                </td>
                              </tr>
                          ))}
                        </tbody>
                      </table>
                      </section>
                    )}
                  </div>
                )}

                {tabDetalle === 'ia' && (
                  <div className="card">
                    <div className="card-title">
                      <h3>IA documental</h3>
                      <button className="primary" onClick={analizarOP}>Ejecutar análisis</button>
                    </div>
                    {cargandoAnalisis ? (
                      <p className="empty">Recuperando análisis de la Orden de Pago...</p>
                    ) : errorAnalisis ? (
                      <div className="warning-panel">{errorAnalisis}</div>
                    ) : !analisis ? (
                      <p className="empty">Ejecutá el análisis para ver el resumen inteligente del expediente.</p>
                    ) : !analisis.op_detectada ? (
                      <div className="warning-panel">No existe OP cargada para analizar.</div>
                    ) : analisis.modo === 'EXTRACCION_FALLIDA' ? (
                      <div className="warning-panel">
                        <strong>
                          La Orden de Pago fue incorporada al expediente, pero no fue
                          posible extraer la información necesaria para generar la
                          disposición.
                        </strong>
                        <p>
                          No fue posible leer correctamente el contenido de la Orden de Pago.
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
                              <dt>Total OP</dt><dd>{formatearCentavosARS(comparacion.totalOpCentavos)}</dd>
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
                          <div><strong>Liquidación</strong><p>{analisis.liquidacion || '-'}</p></div>
                          <div><strong>OP</strong><p>{normalizarNumeroOP(analisis.orden_pago)}</p></div>
                          <div><strong>Fecha OP</strong><p>{analisis.fecha_op ? formatearFechaArgentina(analisis.fecha_op) : '-'}</p></div>
                          <div><strong>Importe bruto</strong><p>{moneda(analisis.importe_bruto)}</p></div>
                          <div><strong>Importe neto</strong><p>{moneda(analisis.importe_neto)}</p></div>
                          <div><strong>Total retenciones</strong><p>{moneda(analisis.importe_total_retenciones)}</p></div>
                          <div><strong>UC</strong><p>{formatearCantidadUC(analisis.cantidad_uc)}</p></div>
                          <div><strong>Procedimiento</strong><p>{analisis.procedimiento}</p></div>
                          <div><strong>Norma</strong><p>{analisis.norma_uc}</p></div>
                        </div>

                        <div className="subcard">
                          <h4>Checklist inteligente</h4>
                          <div className="checklist-grid">
                            <p className={analisis.op_detectada ? 'ok' : 'warn'}><IndicadorBinario completo={analisis.op_detectada} /> OP cargada</p>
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
                            El sistema controla si el requisito está acreditado: archivo, checklist o dato automático de la OP.
                          </p>
                          <div className="evidence-grid">
                            <p className="ok"><CircleCheck className="inline-status-icon" aria-hidden="true" /> OP <span>PDF cargado</span></p>
                            <p className={analisis.proveedor ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.proveedor)} /> Proveedor <span>Dato OP</span></p>
                            <p className={analisis.cuit ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.cuit)} /> CUIT <span>Dato OP</span></p>
                            <p className={analisis.documentos_comerciales.length ? 'ok' : 'warn'}><IndicadorBinario completo={Boolean(analisis.documentos_comerciales.length)} /> Facturas <span>{analisis.documentos_comerciales.length ? 'Detectadas en OP' : 'Archivo o checklist'}</span></p>
                            <p className={!analisis.faltantes.includes('Remito o conformidad firmada') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Remito o conformidad firmada')} /> Remito / conformidad <span>Archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Validación CAE') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Validación CAE')} /> CAE <span>Consulta, archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Certificado Fiscal ARBA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Certificado Fiscal ARBA')} /> ARBA <span>Archivo o checklist</span></p>
                            <p className={!analisis.faltantes.includes('Constancia ARCA') ? 'ok' : 'warn'}><IndicadorBinario completo={!analisis.faltantes.includes('Constancia ARCA')} /> ARCA <span>Archivo o checklist</span></p>
                          </div>
                          <div className="info-note">
                            Las retenciones son informativas: las calcula el sistema que emite la OP y no requieren carga documental separada.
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
                )}

                {tabDetalle === 'validacion' && (
                  <div id="expediente-validacion" className="card expediente-scroll-target">
                    <div className="card-title">
                      <h3>Validación administrativa</h3>
                      <span className={validacionAdministrativaCompleta ? 'badge green' : 'badge yellow'}>
                        {textoValidacionAdministrativa[consultaValidacion]}
                      </span>
                    </div>
                    {validacion && <p>Resultado de los controles: {validacion.estado_general}</p>}
                    {!validacion ? (
                      <p className="empty">Presioná “Ver validación” para ejecutar los controles.</p>
                    ) : (
                      <>
                        <div className="administrative-controls">
                          <section>
                            <h4>Controles obligatorios</h4>
                            <div className="administrative-controls-list">
                              {validacion.controles
                                .filter((control) => CONTROLES_OBLIGATORIOS_VALIDACION.has(control.control))
                                .map((control) => (
                                  <div
                                    className="administrative-control"
                                    key={control.control}
                                    title={control.observacion || undefined}
                                  >
                                    <span
                                      className={`validation-control-icon ${claseValidacion(control.estado)}`}
                                      aria-label={etiquetaValidacion(control.estado)}
                                    >
                                      {iconoValidacion(control.estado)}
                                    </span>
                                    <span>{control.control}</span>
                                  </div>
                                ))}
                            </div>
                          </section>

                          <section>
                            <h4>Documentación y controles complementarios</h4>
                            <div className="administrative-controls-list">
                              {validacion.controles
                                .filter((control) => !CONTROLES_OBLIGATORIOS_VALIDACION.has(control.control))
                                .map((control) => (
                                  <div
                                    className="administrative-control"
                                    key={control.control}
                                    title={control.observacion || undefined}
                                  >
                                    <span
                                      className={`validation-control-icon ${claseValidacion(control.estado)}`}
                                      aria-label={etiquetaValidacion(control.estado)}
                                    >
                                      {iconoValidacion(control.estado)}
                                    </span>
                                    <span>{control.control}</span>
                                  </div>
                                ))}
                            </div>
                          </section>

                          <div className="administrative-controls-legend" aria-label="Referencia de estados">
                            <span><CircleCheck aria-hidden="true" /> Cumplido</span>
                            <span><TriangleAlert aria-hidden="true" /> Advertencia</span>
                            <span><CircleX aria-hidden="true" /> Error bloqueante</span>
                          </div>
                        </div>

                        {validacion.estado_general === 'VERDE' && seleccionado.estado !== 'VALIDADO' && !expedienteTerminal && (
                          <div className="validation-action-panel green-panel">
                            <h4>Validación documental completa</h4>
                            <p>Todas las evidencias requeridas fueron acreditadas. El expediente puede ser validado para continuar con la generación de la Disposición.</p>
                            <button className="primary" disabled={expedienteTerminal} onClick={validarExpediente}>Validar expediente</button>
                          </div>
                        )}

                        {validacion.estado_general === 'AMARILLO' && (
                          <div className="validation-action-panel yellow-panel">
                            <h4>Validación con observaciones</h4>
                            <p>Existen evidencias pendientes.</p>
                            {!expedienteTerminal && (
                              <>
                                <p>Si la documentación existe en el expediente físico, podés acreditarla mediante checklist y volver a consultar la validación.</p>
                                <button className="secondary" onClick={cargarChecklistFisico}>Acreditar documentación física</button>

                                <div className="observation-box">
                                  <p>Si aun así corresponde avanzar con observaciones, ingresá el motivo administrativo.</p>
                                  <textarea
                                    value={motivoObservacion}
                                    onChange={(e) => setMotivoObservacion(e.target.value)}
                                    placeholder="Ejemplo: Se continúa con observaciones porque la documentación será incorporada posteriormente."
                                  />
                                  <button className="primary" onClick={validarConObservaciones}>Validar con observaciones</button>
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {validacion.estado_general === 'ROJO' && (
                          <div className="validation-action-panel red-panel">
                            <h4>Validación bloqueada</h4>
                            {!seleccionado.numero_interno.trim() ? (
                              <>
                                <p>Falta el número interno del expediente.</p>
                                {puedeEditarNumeros && (
                                  <button type="button" className="secondary" onClick={abrirEdicionNumeros}>Completar número interno</button>
                                )}
                              </>
                            ) : <p>Existen errores críticos que deben corregirse antes de continuar.</p>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {tabDetalle === 'historial' && (
                  <div className="card expediente-timeline-card">
                    <div className="expediente-timeline-heading">
                      <div>
                        <span className="eyebrow">Cronología administrativa</span>
                        <h3>Historial durable del Expediente</h3>
                      </div>
                      <span className="badge blue">{timeline.length} actuaciones</span>
                    </div>
                    {timeline.length === 0 ? <p className="empty">Sin actuaciones persistidas.</p> : (
                      <ol className="expediente-timeline-list">
                        {timeline.map((evento) => (
                          <li
                            className="expediente-timeline-item"
                            key={textoMetadata(evento.metadatos, 'historial_id') || `${evento.tipo}-${evento.entidad_origen}-${evento.entidad_origen_id}-${evento.fecha_hora}`}
                          >
                            <span className="expediente-timeline-marker" aria-hidden="true" />
                            <div className="expediente-timeline-content">
                              <div className="expediente-timeline-title">
                                <div>
                                  <time dateTime={evento.fecha_hora}>
                                    {evento.metadatos.precision_fecha === 'DIA'
                                      ? formatearFechaArgentina(evento.fecha_hora)
                                      : formatearFechaHora(evento.fecha_hora)}
                                  </time>
                                  <strong>{evento.titulo}</strong>
                                </div>
                                {evento.documento_op_id && (
                                  <span className="badge blue">
                                    {identidadAdministrativaOP(evento.metadatos)}
                                  </span>
                                )}
                              </div>
                              {evento.descripcion && <p>{evento.descripcion}</p>}
                              <div className="expediente-timeline-metadata">
                                <span>Usuario: {evento.usuario || 'No registrado'}</span>
                                {typeof evento.metadatos.fecha_administrativa === 'string' && (
                                  <span>Fecha administrativa: {formatearFecha(evento.metadatos.fecha_administrativa)}</span>
                                )}
                                {typeof evento.metadatos.registrado_en === 'string' && (
                                  <span>Registrado: {formatearFechaHora(evento.metadatos.registrado_en)}</span>
                                )}
                                {typeof evento.metadatos.motivo === 'string' && evento.metadatos.motivo && (
                                  <span>Motivo: {evento.metadatos.motivo}</span>
                                )}
                                {typeof evento.metadatos.resultado === 'string' && (
                                  <span>Resultado: {etiquetaEstado(evento.metadatos.resultado)}</span>
                                )}
                              </div>
                              <details className="timeline-technical-details">
                                <summary>Datos técnicos</summary>
                                <span>{evento.entidad_origen} · {evento.entidad_origen_id}</span>
                                {evento.metadatos.origen_historial && <span>Origen: {evento.metadatos.origen_historial}</span>}
                                {evento.documento_op_id && <span>Documento: {evento.documento_op_id}</span>}
                              </details>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </section>

              {!disposicionEmitida && <aside className="next-action-panel">
                <section>
                  <span className="eyebrow">Consultas disponibles</span>
                  <nav className="workflow-consultations">
                    <button
                      className={tabDetalle === 'workflow' ? 'active' : ''}
                      type="button"
                      onClick={() => setTabDetalle('workflow')}
                    >
                      Estado del trámite
                    </button>
                    <button
                      className={tabDetalle === 'documentos' ? 'active' : ''}
                      type="button"
                      onClick={() => { void abrirDocumentos(); }}
                    >
                      Documentos
                    </button>
                    <button
                      className={tabDetalle === 'ia' ? 'active' : ''}
                      type="button"
                      onClick={() => setTabDetalle('ia')}
                    >
                      Análisis
                    </button>
                    <button
                      className={tabDetalle === 'historial' ? 'active' : ''}
                      type="button"
                      onClick={() => setTabDetalle('historial')}
                    >
                      Historial
                    </button>
                    <button
                      className={tabDetalle === 'validacion' ? 'active' : ''}
                      type="button"
                      onClick={() => void consultarValidacion()}
                    >
                      Validación
                    </button>
                    {solicitudOrigenExpediente && (
                      <button type="button" onClick={abrirSolicitudOrigen}>
                        Abrir Solicitud
                      </button>
                    )}
                  </nav>
                </section>
              </aside>}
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

            <ProveedoresAdmin />
          </div>
        )}
      </section>
      {mostrarChecklistFisico && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="card-title">
              <h3>Checklist de existencia física</h3>
              <button className="small-button" onClick={() => setMostrarChecklistFisico(false)}>Cerrar</button>
            </div>
            <p className="muted">Marcá los documentos que obran físicamente en el expediente papel. Esto acredita la evidencia sin cargar el PDF.</p>

            <label className="check-row">
              <input type="checkbox" checked={checklistFisico.factura} onChange={(e) => setChecklistFisico({ ...checklistFisico, factura: e.target.checked })} />
              Facturas verificadas en expediente físico
            </label>
            <label className="check-row">
              <input type="checkbox" checked={checklistFisico.remito_conformidad} onChange={(e) => setChecklistFisico({ ...checklistFisico, remito_conformidad: e.target.checked })} />
              Remito / conformidad / acta de recepción obrante
            </label>
            <label className="check-row">
              <input type="checkbox" checked={checklistFisico.cae} onChange={(e) => setChecklistFisico({ ...checklistFisico, cae: e.target.checked })} />
              CAE verificado
            </label>
            <label className="check-row">
              <input type="checkbox" checked={checklistFisico.arca} onChange={(e) => setChecklistFisico({ ...checklistFisico, arca: e.target.checked })} />
              Constancia ARCA obrante
            </label>
            <label className="check-row">
              <input type="checkbox" checked={checklistFisico.arba} onChange={(e) => setChecklistFisico({ ...checklistFisico, arba: e.target.checked })} />
              Certificado Fiscal ARBA obrante
            </label>

            <label>Observaciones del operador</label>
            <textarea value={checklistFisico.observaciones || ''} onChange={(e) => setChecklistFisico({ ...checklistFisico, observaciones: e.target.value })} placeholder="Detalle cómo fue verificada la documentación física." />

            <div className="actions">
              <button className="secondary" onClick={() => setMostrarChecklistFisico(false)}>Cancelar</button>
              <button className="primary" disabled={expedienteTerminal} onClick={guardarChecklistFisico}>Guardar checklist</button>
            </div>
          </div>
        </div>
      )}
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
  abrir: (exp: Expediente) => void;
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
              {proximasAcciones[exp.id]?.etiqueta || 'Consultar expediente'}
            </td>
            <td><button className="small-button" onClick={() => abrir(exp)}>Abrir</button></td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<AuthGate><App /></AuthGate>);
