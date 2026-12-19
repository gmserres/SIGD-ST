type TextoBorrador = { visto: string; considerando: string; dispone: string };
type Editable = TextoBorrador & { numero_disposicion?: string | null; ejercicio?: number | null; ejercicio_imputacion?: number | null; fecha_disposicion?: string | null };
type Revision = { id_borrador: string; version: number };

export function mismoTextoBorrador(a: TextoBorrador | null, b: TextoBorrador | null): boolean;
export function conciliarBorrador<T extends Editable>(
  visible: T | null, guardadoAnterior: T | null, guardadoActual: T | null,
): T | null;
export function hayCambiosBorrador(visible: Editable | null, guardado: Editable | null): boolean;
export function cambioVersionBorrador(base: Revision | null, remoto: Revision | null): boolean;
