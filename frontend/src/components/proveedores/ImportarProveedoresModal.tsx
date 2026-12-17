import { useState } from 'react';

import { importarProveedoresCsv } from '../../api/proveedores';
import type { EstadoProveedorCSV, ImportacionProveedores } from '../../api/proveedores';
import { Button, Field, Modal, Notice } from '../ui';

const etiquetas: Record<EstadoProveedorCSV, string> = {
  nuevo: 'Nuevos',
  sin_diferencias: 'Sin diferencias',
  razon_social_distinta: 'Razón social distinta',
  inactivo: 'Inactivos',
  invalido: 'Inválidos',
  duplicado: 'Duplicados en el archivo',
  incorporado: 'Incorporados',
};

export function ImportarProveedoresModal({ cerrar, actualizar }: {
  cerrar: () => void;
  actualizar: () => Promise<void>;
}) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [revision, setRevision] = useState<ImportacionProveedores | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');

  async function procesar(confirmacion?: string) {
    if (!archivo || procesando) return;
    setProcesando(true);
    setError('');
    try {
      const resultado = await importarProveedoresCsv(archivo, confirmacion);
      setRevision(resultado);
      if (resultado.confirmada) await actualizar();
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : 'No fue posible procesar el archivo.');
    } finally {
      setProcesando(false);
    }
  }

  return (
    <Modal title="Importar proveedores desde CSV" open wide onRequestClose={() => { if (!procesando) cerrar(); }}>
      <Field label="Archivo CSV de SICOINCE">
        {(control) => <input {...control} type="file" accept=".csv,text/csv" disabled={procesando}
          onChange={(event) => {
            setArchivo(event.target.files?.[0] ?? null);
            setRevision(null);
            setError('');
          }} />}
      </Field>
      {error && <Notice tone="danger" title={error} />}
      {revision && <>
        {revision.confirmada && <Notice tone="success" title="Importación confirmada">
          Incorporados: {revision.incorporadas}. Omitidos: {revision.omitidas}. Con observaciones: {revision.observadas}.
        </Notice>}
        {revision.errores > 0 && <Notice tone="danger" title="Corregí los registros inválidos o duplicados para confirmar." />}
        <ul aria-label="Resumen de importación">
          {(Object.keys(etiquetas) as EstadoProveedorCSV[])
            .filter((estado) => revision.confirmada ? estado !== 'nuevo' : estado !== 'incorporado')
            .map((estado) => <li key={estado}>{etiquetas[estado]}: {revision.cantidades[estado]}</li>)}
        </ul>
        <div className="proveedores-table-wrap">
          <table>
            <thead><tr><th>Fila</th><th>CUIT</th><th>Razón social del CSV</th>
              <th>Resultado</th><th>Razón social vigente</th><th>Observaciones</th></tr></thead>
            <tbody>{revision.filas.map((fila) => <tr key={fila.fila}>
              <td>{fila.fila}</td><td>{fila.cuit || '—'}</td><td>{fila.razon_social || '—'}</td>
              <td>{etiquetas[fila.estado]}</td><td>{fila.razon_social_vigente ?? '—'}</td>
              <td>{fila.mensaje ?? '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
      <div className="actions">
        <Button onClick={cerrar} disabled={procesando}>Cerrar</Button>
        <Button variant="secondary" onClick={() => void procesar()} disabled={!archivo || procesando}>
          Revisar archivo
        </Button>
        {revision && !revision.confirmada && <Button variant="primary"
          onClick={() => void procesar(revision.huella)}
          disabled={procesando || revision.errores > 0 || revision.cantidades.nuevo === 0}>
          Confirmar importación
        </Button>}
      </div>
    </Modal>
  );
}
