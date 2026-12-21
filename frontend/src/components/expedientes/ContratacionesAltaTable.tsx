import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fechaInstitucionalISO as fechaHoy } from '../../utils/fechas';
import { listarProveedores } from '../../api/proveedores';
import type { Proveedor } from '../../api/proveedores';
import type { ContratacionInput } from '../../api/contrataciones';
import { formatearCentavosARS, importeACentavos } from '../../utils/moneda.mjs';

type Props = {
  value: ContratacionInput[];
  onChange: (rows: ContratacionInput[]) => void;
  disabled?: boolean;
  compact?: boolean;
  panoramica?: boolean;
  ejercicioExpediente?: number;
};


const filaVacia = (): ContratacionInput => ({
  proveedor_id: '', objeto: '', importe_contratado: '', fecha: fechaHoy(),
});

export function ContratacionesAltaTable({ value, onChange, disabled = false, compact = false, panoramica = false, ejercicioExpediente }: Props) {
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    listarProveedores({ activo: true })
      .then((resultado) => { if (vigente) setProveedores(resultado); })
      .catch((err: unknown) => { if (vigente) setError(err instanceof Error ? err.message : 'No fue posible cargar proveedores.'); });
    return () => { vigente = false; };
  }, []);

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase('es');
    if (!termino) return proveedores;
    return proveedores.filter((p) => p.razon_social.toLocaleLowerCase('es').includes(termino) || p.cuit.includes(termino.replace(/\D/g, '')));
  }, [busqueda, proveedores]);

  const cambiar = (index: number, patch: Partial<ContratacionInput>) => {
    onChange(value.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  };
  const agregar = () => onChange([...value, filaVacia()]);
  const quitar = (index: number) => onChange(value.filter((_, rowIndex) => rowIndex !== index));
  const importesCentavos = value.map((row) => importeACentavos(row.importe_contratado));
  const totalCentavos = importesCentavos.some((amount) => amount === null)
    ? null
    : importesCentavos.reduce<bigint>((sum, amount) => sum + (amount ?? 0n), 0n);

  return (
    <section className={`contract-entry ${compact ? 'compact' : ''}${panoramica ? ' contract-entry-panoramica' : ''}`}>
      <div className="contract-entry-heading">
        <div><span className="eyebrow">Fondo Compensador</span><h4>Contrataciones y proveedores</h4></div>
        <label className="contract-search">Buscar proveedor<input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Razón social o CUIT" disabled={disabled} /></label>
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      <div className="contract-table-wrap">
        <table className="contract-table">
          <thead><tr><th>Proveedor</th><th>CUIT</th><th>Objeto de la contratación</th><th>Importe contratado</th>{!compact && <th>Fecha</th>}<th>Ejercicio</th><th>Acciones</th></tr></thead>
          <tbody>
            {value.length === 0 && <tr><td colSpan={compact ? 6 : 7} className="empty-cell">Agregá al menos una contratación para crear el expediente.</td></tr>}
            {value.map((row, index) => {
              const selected = proveedores.find((provider) => provider.id_proveedor === row.proveedor_id);
              const options = selected && !visibles.some((provider) => provider.id_proveedor === selected.id_proveedor) ? [selected, ...visibles] : visibles;
              return <tr key={`contratacion-${index}`}>
                <td data-label="Proveedor"><select aria-label={`Proveedor de contratación ${index + 1}`} value={row.proveedor_id} disabled={disabled} required onChange={(event) => cambiar(index, { proveedor_id: event.target.value })}>
                  <option value="">Seleccionar proveedor</option>
                  {options.map((provider) => <option key={provider.id_proveedor} value={provider.id_proveedor}>{provider.razon_social}</option>)}
                </select>{panoramica && selected && <span className="contract-proveedor-nombre">{selected.razon_social}</span>}</td>
                <td className="contract-cuit" data-label="CUIT">{selected?.cuit || '—'}</td>
                <td data-label="Objeto de la contratación"><input aria-label={`Objeto de contratación ${index + 1}`} value={row.objeto} disabled={disabled} required maxLength={4000} onChange={(event) => cambiar(index, { objeto: event.target.value })} placeholder="Objeto contratado" />
                  {panoramica && row.objeto.length > 40 && <span className="contract-proveedor-nombre">{row.objeto}</span>}</td>
                <td data-label="Importe contratado"><input aria-label={`Importe contratado ${index + 1}`} type="number" min="0.01" step="0.01" inputMode="decimal" value={row.importe_contratado} disabled={disabled} required onChange={(event) => cambiar(index, { importe_contratado: event.target.value })} placeholder="0,00" /></td>
                {!compact && <td data-label="Fecha"><input aria-label={`Fecha de contratación ${index + 1}`} type="date" value={row.fecha} disabled={disabled} required onChange={(event) => cambiar(index, { fecha: event.target.value })} /></td>}
                <td data-label="Ejercicio"><input type="number" min={1900} max={9999} aria-label={`Ejercicio de contratación ${index + 1}`}
                  value={row.ejercicio ?? ''} placeholder={ejercicioExpediente?.toString()} disabled={disabled}
                  onChange={(event) => cambiar(index, { ejercicio: event.target.valueAsNumber || null })} />
                  {row.ejercicio && ejercicioExpediente && row.ejercicio !== ejercicioExpediente &&
                    <small>Distinto del ejercicio del expediente</small>}
                </td>
                <td data-label="Acciones"><button className="icon-button danger" type="button" aria-label={`Quitar contratación ${index + 1}`} title="Quitar contratación" disabled={disabled} onClick={() => quitar(index)}><Trash2 size={16} /></button></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      <div className="contract-entry-footer">
        <button className="secondary" type="button" disabled={disabled} onClick={agregar}><Plus size={16} />Agregar contratación</button>
        <strong>Total contratado: {formatearCentavosARS(totalCentavos)}</strong>
      </div>
    </section>
  );
}
