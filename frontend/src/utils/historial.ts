export type EventoHistorial = {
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

export type ReferenciaHistorial = {
  tipo: 'documento' | 'disposicion' | 'contratacion';
  id?: string;
  etiqueta: string;
  busqueda?: string;
};

export type FiltrosHistorial = { consulta: string; tipo: string; desde: string; hasta: string };
export const filtrosVacios: FiltrosHistorial = { consulta: '', tipo: '', desde: '', hasta: '' };

export function soloFecha(evento: EventoHistorial) {
  return evento.metadatos.precision_fecha === 'DIA' || /^\d{4}-\d{2}-\d{2}$/.test(evento.fecha_hora);
}

function fechaEvento(evento: EventoHistorial) {
  const valor = evento.fecha_hora;
  return new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(valor) ? valor : `${valor}-03:00`);
}

const fechaLocal = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });

function diaEvento(evento: EventoHistorial) {
  if (soloFecha(evento)) return evento.fecha_hora.slice(0, 10);
  const fecha = fechaEvento(evento);
  return Number.isFinite(+fecha) ? fechaLocal.format(fecha) : evento.fecha_hora.slice(0, 10);
}

function normalizar(valor: string) {
  return valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function etiquetaHistorial(valor: string) {
  const nombre = valor.toLowerCase().replaceAll('_', ' ')
    .replace(/\b(op|cuit|gdeba|suna)\b/g, (sigla) => sigla.toUpperCase())
    .replace(/\b(disposicion|contratacion|validacion|formalizacion|invalidacion|incorporacion|numero)\b/g, (texto) =>
      texto === 'numero' ? 'número' : texto.replace(/cion$/, 'ción'));
  return (nombre[0]?.toUpperCase() || '') + nombre.slice(1);
}

export function tipoActuacion(evento: EventoHistorial) {
  const accion = evento.metadatos.accion;
  return evento.tipo === 'ACTUACION_ADMINISTRATIVA' && typeof accion === 'string' && accion.trim()
    ? accion : evento.tipo;
}

export function seleccionarActuaciones(
  filas: readonly { evento: EventoHistorial; referencias: ReferenciaHistorial[] }[],
  filtros: FiltrosHistorial,
  recientes: boolean,
) {
  const palabras = normalizar(filtros.consulta).trim().split(/\s+/).filter(Boolean);
  const visibles = filas.map((fila, indice) => ({ ...fila, indice })).filter(({ evento, referencias }) => {
    if (filtros.tipo && tipoActuacion(evento) !== filtros.tipo) return false;
    const dia = diaEvento(evento);
    if ((filtros.desde && dia < filtros.desde) || (filtros.hasta && dia > filtros.hasta)) return false;
    if (!palabras.length) return true;
    const texto = normalizar([
      evento.titulo, etiquetaHistorial(evento.tipo), evento.usuario, evento.descripcion,
      evento.entidad_origen_id, evento.documento_op_id, ...Object.values(evento.metadatos),
      ...referencias.flatMap(({ etiqueta, id, busqueda }) => [etiqueta, id, busqueda]),
    ].join(' '));
    return palabras.every((palabra) => texto.includes(palabra));
  });
  if (!recientes) return visibles;

  // La API entrega el orden ascendente canónico, con las actuaciones de precisión
  // diaria al final de su día y los empates resueltos por causalidad.
  return visibles.sort(({ evento: a }, { evento: b }) => {
    const instanteA = soloFecha(a) ? null : fechaEvento(a).getTime();
    const instanteB = soloFecha(b) ? null : fechaEvento(b).getTime();
    const diaA = instanteA == null || !Number.isFinite(instanteA) ? a.fecha_hora.slice(0, 10) : new Date(instanteA).toISOString().slice(0, 10);
    const diaB = instanteB == null || !Number.isFinite(instanteB) ? b.fecha_hora.slice(0, 10) : new Date(instanteB).toISOString().slice(0, 10);
    return diaB.localeCompare(diaA) || Number(instanteA === null) - Number(instanteB === null)
      || (instanteA != null && instanteB != null ? instanteB - instanteA : 0);
  });
}
