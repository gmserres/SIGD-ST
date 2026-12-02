/** Normaliza la identidad visible de una OP para no repetir su prefijo. */
export function normalizarNumeroOP(valor: string | null | undefined): string {
  if (!valor?.trim()) return '—';
  return valor.trim().replace(/^(?:OP(?=\s|[_:#/-]|\d)[\s_:#/-]*)+/i, '').trim() || '—';
}
