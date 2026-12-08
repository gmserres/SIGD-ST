export function formatearCUIT(cuit: string | null | undefined): string {
  const valor = cuit?.trim();
  if (!valor) return '—';
  return valor.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3');
}
