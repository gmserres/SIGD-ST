import { useEffect, useState } from 'react';
import { apiRequest } from '../api/apiError';

type Plantilla = {
  denominacion: string; documento: string; fondo: string; estado: string; formato_salida: string; responsable: string;
  recursos: { identificador: string; funcion: string; version: string | null }[];
};

export function PlantillasDocumentales() {
  const [plantillas, setPlantillas] = useState<Plantilla[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let vigente = true;
    void apiRequest<Plantilla[]>('/catalogos/plantillas-documentales')
      .then((datos) => { if (vigente) setPlantillas(datos); })
      .catch(() => { if (vigente) setError(true); });
    return () => { vigente = false; };
  }, []);

  return <section className="card" aria-label="Plantillas documentales">
    <h4>Plantillas documentales</h4>
    {error ? <p role="alert">No se pudo consultar el catálogo de plantillas documentales.</p> :
      !plantillas ? <p role="status">Consultando plantillas…</p> : !plantillas.length ? <p>Sin plantillas disponibles.</p> :
        <div className="proveedores-table-wrap"><table>
          <thead><tr><th scope="col">Plantilla</th><th scope="col">Documento y fondo</th>
            <th scope="col">Recursos y versión</th><th scope="col">Implementación y salida</th>
            <th scope="col">Responsable funcional</th></tr></thead>
          <tbody>{plantillas.map((plantilla) => <tr key={plantilla.denominacion}>
            <th scope="row">{plantilla.denominacion}</th>
            <td>{plantilla.documento}<br />{plantilla.fondo}</td>
            <td>{plantilla.recursos.map((recurso) => <div key={recurso.identificador}>
              <strong>{recurso.funcion}</strong><br />
              <span>{recurso.identificador}</span><br />
              <span className="muted">{recurso.version ?? 'Sin versión registrada'}</span>
            </div>)}</td>
            <td><span className={plantilla.estado === 'Implementada' ? 'badge green' : 'badge yellow'}>{plantilla.estado}</span>
              <br />{plantilla.formato_salida}</td>
            <td>{plantilla.responsable}</td>
          </tr>)}</tbody>
        </table></div>}
  </section>;
}
