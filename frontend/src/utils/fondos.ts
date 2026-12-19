const etiquetas: ReadonlyMap<string, string> = new Map([
  ['FONDO_COMPENSADOR', 'Fondo Compensador'],
  ['CUFP', 'CUFP'],
  ['OTRO', 'Otro'],
]);

export function etiquetaFondoInterviniente(fondo: string | null | undefined) {
  return fondo ? etiquetas.get(fondo) ?? fondo : 'No determinado';
}
