type TextoBorrador = { visto: string; considerando: string; dispone: string };

export function mismoTextoBorrador(a: TextoBorrador | null, b: TextoBorrador | null): boolean;
export function conciliarBorrador<T extends TextoBorrador>(
  visible: T | null, guardadoAnterior: T | null, guardadoActual: T | null,
): T | null;
