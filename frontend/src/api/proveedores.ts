import { apiRequest } from './apiError';

export type Proveedor = {
  id_proveedor: string;
  cuit: string;
  razon_social: string;
  activo: boolean;
};

export type FiltrosProveedores = {
  buscar?: string;
  activo?: boolean;
};

export type ProveedorCrear = {
  cuit: string;
  razon_social: string;
};

export type ProveedorModificar = {
  razon_social: string;
  motivo: string;
};

function rutaProveedor(proveedorId: string): string {
  return `/proveedores/${encodeURIComponent(proveedorId)}`;
}

export function listarProveedores(
  filtros: FiltrosProveedores = {},
): Promise<Proveedor[]> {
  const parametros = new URLSearchParams();

  if (filtros.buscar !== undefined && filtros.buscar.trim()) {
    parametros.set('buscar', filtros.buscar.trim());
  }

  if (filtros.activo !== undefined) {
    parametros.set('activo', String(filtros.activo));
  }

  const consulta = parametros.toString();

  return apiRequest<Proveedor[]>(
    `/proveedores${consulta ? `?${consulta}` : ''}`,
  );
}

export function obtenerProveedor(
  proveedorId: string,
): Promise<Proveedor> {
  return apiRequest<Proveedor>(rutaProveedor(proveedorId));
}

export function crearProveedor(
  datos: ProveedorCrear,
): Promise<Proveedor> {
  return apiRequest<Proveedor>('/proveedores', {
    method: 'POST',
    body: JSON.stringify(datos),
  });
}

export function modificarRazonSocialProveedor(
  proveedorId: string,
  datos: ProveedorModificar,
): Promise<Proveedor> {
  return apiRequest<Proveedor>(rutaProveedor(proveedorId), {
    method: 'PATCH',
    body: JSON.stringify(datos),
  });
}

export function cambiarEstadoProveedor(
  proveedorId: string,
  activo: boolean,
  motivo: string,
): Promise<Proveedor> {
  return apiRequest<Proveedor>(
    `${rutaProveedor(proveedorId)}/estado`,
    {
      method: 'PATCH',
      body: JSON.stringify({ activo, motivo }),
    },
  );
}

export type ProveedorActuacion = {
  accion: string;
  registrada_en: string;
  usuario_nombre: string;
  valor_anterior: string | boolean | null;
  valor_nuevo: string | boolean;
  motivo: string | null;
};

export function historialProveedor(id: string): Promise<ProveedorActuacion[]> {
  return apiRequest<ProveedorActuacion[]>(rutaProveedor(id) + '/historial');
}
export type EstadoProveedorCSV = 'nuevo' | 'sin_diferencias' | 'razon_social_distinta' |
  'inactivo' | 'invalido' | 'duplicado' | 'incorporado';

export type ImportacionProveedores = {
  huella: string;
  filas: {
    fila: number;
    cuit: string;
    razon_social: string;
    estado: EstadoProveedorCSV;
    mensaje: string | null;
    razon_social_vigente: string | null;
  }[];
  cantidades: Record<EstadoProveedorCSV, number>;
  incorporadas: number;
  omitidas: number;
  observadas: number;
  errores: number;
  confirmada: boolean;
};

export function importarProveedoresCsv(archivo: File, confirmacion?: string): Promise<ImportacionProveedores> {
  const datos = new FormData();
  datos.append('archivo', archivo);
  if (confirmacion !== undefined) datos.append('confirmacion', confirmacion);
  return apiRequest<ImportacionProveedores>('/proveedores/importacion', { method: 'POST', body: datos });
}
