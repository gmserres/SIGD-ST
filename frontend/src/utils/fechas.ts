let zonaInstitucional = 'America/Argentina/Buenos_Aires';

export function configurarZonaHorariaInstitucional(zona: string) {
  zonaInstitucional = zona;
}

export function fechaInstitucionalISO(fecha = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: zonaInstitucional }).format(fecha);
}
const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})/;
const TIENE_ZONA = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export function formatearFechaArgentina(valor: string | null | undefined): string {
  if (!valor) return '—';
  const coincidencia = FECHA_ISO.exec(valor);
  if (!coincidencia) return valor;
  const [, anio, mes, dia] = coincidencia;
  return `${dia}/${mes}/${anio}`;
}

export function formatearFechaHoraArgentina(
  valor: string | null | undefined,
  fechaSinZonaEsUTC = false,
  opciones: { segundos?: boolean } = {},
): string {
  if (!valor) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return formatearFechaArgentina(valor);
  const fechaNormalizada = TIENE_ZONA.test(valor)
    ? valor
    : `${valor}${fechaSinZonaEsUTC ? 'Z' : '-03:00'}`;
  const fecha = new Date(fechaNormalizada);
  if (!Number.isFinite(fecha.getTime())) return valor;
  return new Intl.DateTimeFormat('es-AR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    second: opciones.segundos ? '2-digit' : undefined,
    timeZone: zonaInstitucional,
  }).format(fecha);
}
