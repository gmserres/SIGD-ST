import { useEffect, useState, type ReactNode } from 'react';
import { obtenerBorradorDisposicionOP, type DisposicionBorrador, type DisposicionEmitida } from '../../api/disposiciones';
import { etiquetasDisposicion, estadoDisposicion, filtrarDisposiciones, type EstadoFilaDisposicion, type FilaDisposicion } from '../../utils/disposicionesVista';
import { normalizarNumeroOP } from '../../utils/identidadOP';
import { formatearMonedaARS } from '../../utils/moneda.mjs';
import { Button, CompactTable, Field, Notice } from '../ui';

export const idDisposicionLegacy = 'expediente-actuacion-legacy';
export const anclaDisposicion = (id: string) => id === idDisposicionLegacy ? id : `disposicion-${id}`;

type Orden = { id: string; numero_op?: string | null; proveedor?: string | null; importe_bruto_op?: string | number | null; bloqueo?: string };
type CargaBorrador = { revision: number; borrador?: DisposicionBorrador | null; error?: true };
type RenderDetalle = (fila: FilaDisposicion, abierto: boolean, onCerrar: () => void, onBorrador: (valor: DisposicionBorrador | null) => void) => ReactNode;

const estadosConteo: EstadoFilaDisposicion[] = ['BORRADOR', 'EMITIDA', 'FORMALIZADA', 'PENDIENTE'];
const tonos: Record<EstadoFilaDisposicion, string> = {
  BORRADOR: 'blue', EMITIDA: 'blue', FORMALIZADA: 'green', PENDIENTE: 'yellow', CONSULTANDO: 'gray', NO_DISPONIBLE: 'red',
};

export function DisposicionesExpediente({ expedienteId, revision, ordenes, emitidas, terminal, cargando, error, errorDescarga, referencia, fechaFirmaLegacy, selected,
  onSelect, renderDetalle, onDescargar }: {
  expedienteId: string; revision: number; ordenes: Orden[]; emitidas: DisposicionEmitida[];
  terminal: boolean; cargando: boolean; error?: string; errorDescarga?: string; referencia?: string | null; fechaFirmaLegacy?: string | null; selected: string | null;
  onSelect: (id: string | null) => void; renderDetalle: RenderDetalle; onDescargar: (id: string) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const [borradores, setBorradores] = useState<Record<string, CargaBorrador>>({});
  const [locales, setLocales] = useState<Record<string, CargaBorrador>>({});
  const opsEmitidas = new Set(emitidas.map((acto) => acto.documento_op_id));
  const sinEmitir = ordenes.filter(({ id }) => !opsEmitidas.has(id));
  const claveLectura = JSON.stringify(sinEmitir.map(({ id }) => id));
  useEffect(() => {
    if (cargando || error) return;
    let vigente = true;
    for (const id of JSON.parse(claveLectura) as string[]) {
      void obtenerBorradorDisposicionOP(expedienteId, id, revision).then(
        (borrador) => { if (vigente) setBorradores((actuales) => ({ ...actuales, [id]: { revision, borrador } })); },
        () => { if (vigente) setBorradores((actuales) => ({ ...actuales, [id]: { revision, error: true } })); },
      );
    }
    return () => { vigente = false; };
  }, [cargando, claveLectura, error, expedienteId, revision]);
  useEffect(() => {
    if (selected) setAbiertas((actuales) => actuales.includes(selected) ? actuales : [...actuales, selected]);
  }, [selected]);

  const filas: FilaDisposicion[] = emitidas.map((acto) => ({
    id: acto.documento_op_id || idDisposicionLegacy,
    numero: acto.numero_disposicion, op: acto.numero_op, proveedor: acto.proveedor,
    importe: acto.importe, estado: !acto.documento_op_id && fechaFirmaLegacy ? 'FORMALIZADA' : estadoDisposicion(acto),
    word: Boolean(acto.ruta_docx?.trim()),
  }));
  if (!emitidas.length && referencia && !cargando) filas.push({ id: idDisposicionLegacy, numero: referencia, estado: 'NO_DISPONIBLE' });
  for (const op of sinEmitir) {
    const resultado = locales[op.id]?.revision === revision ? locales[op.id] : borradores[op.id]?.revision === revision ? borradores[op.id] : undefined;
    const borrador = resultado?.borrador;
    if (terminal && !borrador) continue;
    filas.push({
      id: op.id, op: op.numero_op, numero: borrador?.numero_disposicion,
      proveedor: borrador?.proveedor_definitivo_razon_social || op.proveedor, importe: op.importe_bruto_op,
      estado: borrador ? 'BORRADOR' : resultado?.error || error ? 'NO_DISPONIBLE' : resultado ? 'PENDIENTE' : 'CONSULTANDO',
      bloqueo: terminal ? undefined : op.bloqueo || (borrador?.obsoleto ? 'Borrador obsoleto'
        : borrador?.estado_habilitacion_actual && borrador.estado_habilitacion_actual !== 'HABILITADO' ? 'Liquidación no habilitada' : undefined),
    });
  }
  const visibles = filtrarDisposiciones(filas, busqueda, estado);
  const abrir = (id: string) => onSelect(id);
  const cerrar = (id: string) => {
    onSelect(null);
    requestAnimationFrame(() => {
      const retorno = document.getElementById(anclaDisposicion(id)) ?? document.getElementById('expediente-disposiciones');
      retorno?.focus({ preventScroll: true });
    });
  };

  return <section id="expediente-disposiciones" tabIndex={-1} className="card d-disposiciones">
    <ul className="d-contadores" aria-label="Disposiciones por estado">
      {estadosConteo.filter((item) => !terminal || item !== 'PENDIENTE').map((item) => (
        <li key={item}><span className={`badge ${tonos[item]}`}>{filas.filter((fila) => fila.estado === item).length}</span> {etiquetasDisposicion[item]}</li>
      ))}
    </ul>
    <div className="d-filtros">
      <Field label="Buscar disposición">{(props) => <input {...props} type="search" placeholder="Número, liquidación o proveedor"
        value={busqueda} onChange={(event) => setBusqueda(event.target.value)} />}</Field>
      <Field label="Estado de disposición">{(props) => <select {...props} value={estado} onChange={(event) => setEstado(event.target.value)}>
        <option value="">Todos</option>
        {Object.entries(etiquetasDisposicion).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        {!terminal && <option value="BLOQUEADA">Con bloqueo</option>}
      </select>}</Field>
    </div>
    {cargando && <p role="status">Consultando disposiciones…</p>}
    {error && <Notice title={error} tone="danger" />}
    {errorDescarga && <Notice title={errorDescarga} tone="danger" />}
    <CompactTable caption="Disposiciones del expediente">
      <thead><tr>{['Número', 'Liquidación vinculada', 'Proveedor', 'Importe bruto', 'Estado', 'Acciones'].map((titulo) =>
        <th key={titulo} scope="col">{titulo}</th>)}</tr></thead>
      <tbody>{visibles.length ? visibles.map((fila) => <tr key={fila.id}>
        <td>{fila.numero || (fila.estado === 'BORRADOR' ? 'Sin numerar' : '—')}</td>
        <td>{normalizarNumeroOP(fila.op)}</td>
        <td>{fila.proveedor || '—'}</td>
        <td className="ds-amount">{fila.importe == null ? '—' : formatearMonedaARS(fila.importe)}</td>
        <td><span className={`badge ${tonos[fila.estado]}`}>{etiquetasDisposicion[fila.estado]}</span>
          {fila.bloqueo && <small className="d-bloqueo">{fila.bloqueo}</small>}</td>
        <td><div className="ds-actions">
          <Button id={anclaDisposicion(fila.id)} aria-label={`Ver detalle de ${fila.numero || fila.op || 'la disposición'}`}
            onClick={() => abrir(fila.id)}>Ver detalle</Button>
          {fila.word && <Button onClick={() => onDescargar(fila.id)}>Descargar Word</Button>}
        </div></td>
      </tr>) : <tr><td colSpan={6}>{cargando ? 'Consultando…' : filas.length ? 'Sin coincidencias para estos filtros.' : 'Sin disposiciones disponibles.'}</td></tr>}</tbody>
    </CompactTable>
    {filas.filter(({ id }) => id === selected || abiertas.includes(id)).map((fila) =>
      <div key={fila.id}>{renderDetalle(fila, selected === fila.id, () => cerrar(fila.id),
        (borrador) => setLocales((actuales) => ({ ...actuales, [fila.id]: { revision, borrador } })))}</div>
    )}
  </section>;
}
