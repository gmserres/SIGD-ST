/** Presenta liquidaciones SICOINCE en formato canónico y conserva la lectura histórica. */
export function normalizarNumeroOP(valor: string | null | undefined): string {
  if (!valor?.trim()) return '—';
  const directo = valor.trim().match(/^([1-9]\d{3})\s*-\s*(\d{1,18})$/);
  const inverso = valor.trim().match(/^(\d{1,18})\s*\/\s*([1-9]\d{3})$/);
  if (directo || inverso) {
    const ejercicio = directo?.[1] ?? inverso?.[2];
    const numero = (directo?.[2] ?? inverso?.[1])?.replace(/^0+/, '');
    if (numero) return `${ejercicio}-${numero}`;
  }
  return valor.trim().replace(/^(?:OP(?=\s|[_:#/-]|\d)[\s_:#/-]*)+/i, '').trim() || '—';
}
