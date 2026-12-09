import { authenticatedFetch } from './auth';
import { API_URL } from './config';
import { transferirArchivoProtegido } from './transferenciaDocumento.mjs';

export function consultarArchivoDocumento(
  expedienteId: string, documentoId: string, nombre: string, modo: 'vista' | 'descarga',
) {
  const accion = modo === 'vista' ? 'vista-previa' : 'descargar';
  const ruta = `/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documentoId)}/${accion}`;
  return transferirArchivoProtegido({
    solicitar: () => authenticatedFetch(`${API_URL}${ruta}`),
    modo, nombre,
  });
}

export function descargarArchivoDisposicion(id: string, numero: string) {
  return transferirArchivoProtegido({
    solicitar: () => authenticatedFetch(`${API_URL}/disposiciones/${encodeURIComponent(id)}/descargar`),
    modo: 'descarga', nombre: `DISPOSICION_${numero.replace(/[^\w-]+/g, '_')}.docx`,
    tipoEsperado: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    exigirNombreServidor: true,
  });
}
