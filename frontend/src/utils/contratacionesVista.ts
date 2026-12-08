import type { Contratacion } from '../api/contrataciones';

const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-AR').trim();

export function filtrarContrataciones(contratos: readonly Contratacion[], busqueda: string, estado: string) {
  const texto = normalizar(busqueda);
  const cuit = /^[\d\s-]+$/.test(texto) ? texto.replace(/\D/g, '') : '';
  return contratos.filter((contrato) => (!estado || contrato.estado === estado) && (
    !texto || normalizar(contrato.proveedor_razon_social).includes(texto) ||
    normalizar(contrato.objeto).includes(texto) ||
    Boolean(cuit && contrato.proveedor_cuit.replace(/\D/g, '').includes(cuit))
  ));
}

export function permiteGestionContractual(estadoExpediente: string, responsable: boolean, estadoContrato?: Contratacion['estado']) {
  return responsable && !['CERRADO', 'ARCHIVADO', 'DESISTIDO'].includes(estadoExpediente)
    && (estadoContrato === undefined || estadoContrato === 'VIGENTE');
}

type ActuacionResponsable = {
  entidad_origen: string; entidad_origen_id: string; usuario: string | null;
  metadatos: { accion?: unknown; usuario_id?: unknown };
};

export function nombreResponsableContrato(contrato: Pick<Contratacion, 'id' | 'usuario_responsable'>,
  actuaciones: readonly ActuacionResponsable[], sesion: { id: string; nombre: string }) {
  const id = contrato.usuario_responsable;
  if (!id) return null;
  const alta = actuaciones.find((evento) => evento.metadatos.accion === 'CONTRATACION_CREADA'
    && evento.entidad_origen === 'CONTRATACION' && evento.entidad_origen_id === contrato.id
    && evento.metadatos.usuario_id === id && evento.usuario?.trim());
  return alta?.usuario ?? (sesion.id === id ? sesion.nombre : null);
}
