import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  anularContratacion, crearContratacion, modificarContratacion, obtenerHistorialContractual,
  type Contratacion, type ContratacionInput, type ModificacionContractual,
} from '../../api/contrataciones';
import { filtrarContrataciones, permiteGestionContractual } from '../../utils/contratacionesVista';
import { formatearCUIT } from '../../utils/cuit';
import { fechaInstitucionalISO as fechaHoy, formatearFechaArgentina, formatearFechaHoraArgentina } from '../../utils/fechas';
import { normalizarNumeroOP } from '../../utils/identidadOP';
import { formatearCentavosARS, formatearMonedaARS as dinero, importeACentavos } from '../../utils/moneda.mjs';
import { Button, Checkbox, CompactTable, Field, Modal, Notice, Tabs } from '../ui';
import { ContratacionesAltaTable } from './ContratacionesAltaTable';

type OrdenVinculada = {
  id: string; contratacion_id?: string | null; nombre_archivo: string;
  numero_op?: string | null; importe_bruto_op?: string | number | null; estado_op?: string | null;
};
type Props = {
  expedienteId: string;
  ejercicioExpediente?: number;
  estadoExpediente: string;
  responsable: boolean;
  contratos: Contratacion[];
  ordenes: OrdenVinculada[];
  revision: number;
  seleccion: string | null;
  onSeleccionar: (id: string | null) => void;
  onVolverAlOrigen?: () => boolean;
  nombreResponsable: (contrato: Contratacion) => string | null;
};

const porcentaje = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2, style: 'percent' });
const mensaje = (error: unknown, alternativa: string) => error instanceof Error ? error.message : alternativa;

export function ControlEconomicoContractual({
  expedienteId, ejercicioExpediente, estadoExpediente, responsable, contratos, ordenes, revision, seleccion, onSeleccionar, nombreResponsable, onVolverAlOrigen,
}: Props) {
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [draft, setDraft] = useState<ContratacionInput[]>([]);
  const [agregando, setAgregando] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const buscar = useRef<HTMLInputElement>(null);
  const botonesDetalle = useRef(new Map<string, HTMLButtonElement>());
  const editable = permiteGestionContractual(estadoExpediente, responsable);
  const actual = contratos.find((contrato) => contrato.id === seleccion);
  const visibles = filtrarContrataciones(contratos, busqueda, estado);

  async function guardarNueva() {
    if (!editable || procesando) return;
    if (draft.length !== 1 || !draft[0].proveedor_id || !draft[0].objeto.trim() || !draft[0].importe_contratado || !draft[0].fecha) {
      setError('Completá proveedor, objeto, importe y fecha de la contratación.');
      return;
    }
    setProcesando(true);
    setError('');
    try {
      await crearContratacion(expedienteId, draft[0]);
      setDraft([]);
      setAgregando(false);
    } catch (err) {
      setError(mensaje(err, 'No fue posible agregar la contratación.'));
    } finally {
      setProcesando(false);
    }
  }

  return <section className="card e33-contracts" aria-label="Contrataciones">
    <div className="e33-contract-toolbar">
      <Field label="Buscar contratación">{(props) => <input {...props} ref={buscar} type="search" value={busqueda}
        placeholder="Proveedor, CUIT u objeto" onChange={(event) => setBusqueda(event.target.value)} />}</Field>
      <Field label="Estado contractual">{(props) => <select {...props} value={estado} onChange={(event) => setEstado(event.target.value)}>
        <option value="">Todos</option><option value="VIGENTE">Vigente</option><option value="ANULADA">Anulada</option>
      </select>}</Field>
      {editable && !agregando && <Button variant="primary" onClick={() => {
        setDraft([{ proveedor_id: '', objeto: '', importe_contratado: '', fecha: fechaHoy() }]);
        setError('');
        setAgregando(true);
      }}><Plus size={16} aria-hidden="true" />Agregar contratación</Button>}
    </div>
    {error && <Notice tone="danger" title={error} />}
    {editable && agregando && <div className="contract-add-area">
      <ContratacionesAltaTable value={draft} compact onChange={setDraft} disabled={procesando} ejercicioExpediente={ejercicioExpediente} />
      <div className="actions"><Button variant="neutral" disabled={procesando} onClick={() => { setAgregando(false); setError(''); }}>Cancelar</Button>
        <Button variant="primary" disabled={procesando} onClick={() => void guardarNueva()}>{procesando ? 'Guardando…' : 'Guardar contratación'}</Button></div>
    </div>}
    <CompactTable caption="Contrataciones del expediente">
      <thead><tr>
        {['Proveedor', 'CUIT', 'Objeto', 'Vigente', 'Liquidaciones acumuladas', 'Formalizado', 'Saldo', 'Ejecución', 'Estado', 'Acciones'].map((campo) =>
          <th key={campo} scope="col">{campo}</th>)}
      </tr></thead>
      <tbody>
        {visibles.map((contrato) => <tr key={contrato.id} className={contrato.estado === 'ANULADA' ? 'contract-row-cancelled' : undefined}>
          <td>{contrato.proveedor_razon_social}</td>
          <td className="e33-cuit">{formatearCUIT(contrato.proveedor_cuit)}</td>
          <td>{contrato.objeto}</td>
          <td className="ds-amount">{dinero(contrato.importe_vigente)}</td>
          <td className="ds-amount">{dinero(contrato.importe_op_validas)}</td>
          <td className="ds-amount">{dinero(contrato.importe_op_formalizadas)}</td>
          <td className="ds-amount">{dinero(contrato.saldo_pendiente)}</td>
          <td className="ds-amount">{porcentaje.format(Number(contrato.porcentaje_ejecucion) / 100)}</td>
          <td><EstadoContrato estado={contrato.estado} /></td>
          <td><Button aria-label={`Ver detalle de ${contrato.objeto} · ${contrato.proveedor_razon_social}`}
            ref={(boton) => { if (boton) botonesDetalle.current.set(contrato.id, boton); else botonesDetalle.current.delete(contrato.id); }}
            onClick={() => onSeleccionar(contrato.id)}>Ver detalle</Button></td>
        </tr>)}
        {!visibles.length && <tr><td colSpan={10}>{contratos.length ? 'Sin coincidencias para los filtros seleccionados.' : 'Sin contrataciones registradas.'}</td></tr>}
      </tbody>
    </CompactTable>
    <DetalleContratacion key={actual?.id ?? 'cerrado'} contrato={actual} revision={revision}
      nombreResponsable={actual ? nombreResponsable(actual) : null}
      ordenes={actual ? ordenes.filter((orden) => orden.contratacion_id === actual.id) : []}
      editable={Boolean(actual && permiteGestionContractual(estadoExpediente, responsable, actual.estado))}
      onCerrar={() => {
        onSeleccionar(null);
        if (onVolverAlOrigen?.()) return;
        requestAnimationFrame(() => {
          const origen = actual ? botonesDetalle.current.get(actual.id) : undefined;
          (origen ?? buscar.current)?.focus();
        });
      }} />
  </section>;
}

export function EstadoContrato({ estado }: { estado: Contratacion['estado'] }) {
  return <span className={`badge ${estado === 'VIGENTE' ? 'green' : 'gray'}`}>{estado === 'VIGENTE' ? 'Vigente' : 'Anulada'}</span>;
}

function DetalleContratacion({ contrato, revision, ordenes, editable, onCerrar, nombreResponsable }: {
  contrato?: Contratacion; revision: number; ordenes: OrdenVinculada[]; editable: boolean; onCerrar: () => void;
  nombreResponsable: string | null;
}) {
  const [tab, setTab] = useState<'general' | 'op' | 'historial'>('general');
  const [modo, setModo] = useState<'modificar' | 'anular' | null>(null);
  const [importe, setImporte] = useState('');
  const [motivo, setMotivo] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const [historial, setHistorial] = useState<{ revision: number; items?: ModificacionContractual[]; error?: string }>();
  const id = contrato?.id;

  useEffect(() => {
    if (!editable) setModo(null);
  }, [editable]);

  useEffect(() => {
    if (!id || tab !== 'historial' || historial?.revision === revision) return;
    let vigente = true;
    void obtenerHistorialContractual(id).then(
      (items) => { if (vigente) setHistorial({ revision, items }); },
      (err: unknown) => { if (vigente) setHistorial({ revision, error: mensaje(err, 'No fue posible consultar las modificaciones.') }); },
    );
    return () => { vigente = false; };
  }, [id, tab, revision, historial?.revision]);

  async function confirmarCambio() {
    if (!id || !editable || procesando || !modo) return;
    if (!motivo.trim() || (modo === 'modificar' ? !importe : !confirmado)) {
      setError(modo === 'modificar' ? 'Ingresá el nuevo importe y el motivo.' : 'Ingresá el motivo y confirmá la anulación.');
      return;
    }
    setProcesando(true);
    setError('');
    try {
      if (modo === 'modificar') await modificarContratacion(id, importe, motivo.trim());
      else await anularContratacion(id, motivo.trim());
      setModo(null);
      setHistorial(undefined);
    } catch (err) {
      setError(mensaje(err, 'No fue posible completar la operación.'));
    } finally {
      setProcesando(false);
    }
  }

  if (!contrato) return null;
  const nuevoImporte = importeACentavos(importe);
  const acumulado = importeACentavos(contrato.importe_op_validas);
  const saldoPropuesto = nuevoImporte === null || acumulado === null ? '—' : formatearCentavosARS(nuevoImporte - acumulado);
  const historialActual = historial?.revision === revision ? historial : undefined;
  const datos = [
    ['Proveedor', contrato.proveedor_razon_social], ['CUIT', formatearCUIT(contrato.proveedor_cuit)],
    ['Ejercicio', contrato.ejercicio?.toString() ?? '—'], ['Fecha contractual', formatearFechaArgentina(contrato.fecha)], ['Importe original', dinero(contrato.importe_original)],
    ['Importe vigente', dinero(contrato.importe_vigente)], ['Liquidaciones acumuladas', dinero(contrato.importe_op_validas)],
    ['Importe formalizado', dinero(contrato.importe_op_formalizadas)], ['Saldo', dinero(contrato.saldo_pendiente)],
    [nombreResponsable ? 'Responsable del registro' : 'Responsable del registro (identificador)', nombreResponsable || contrato.usuario_responsable || 'No registrado'],
  ];
  return <Modal title="Detalle de la contratación" wide open onRequestClose={() => { if (!procesando) onCerrar(); }}>
    <div className="e33-modal-context">
      <p><strong>{contrato.objeto}</strong> <EstadoContrato estado={contrato.estado} /></p>
      <Button variant="neutral" data-modal-initial-focus disabled={procesando} onClick={onCerrar}>Cerrar</Button>
    </div>
    {!editable && <p className="muted">Consulta de solo lectura.</p>}
    {error && <Notice tone="danger" title={error} />}
    <Tabs label="Detalle contractual" active={tab} onChange={setTab} items={[
      { id: 'general', label: 'General', content: <>
        <dl className="e33-contract-data">{datos.map(([etiqueta, valor]) => <div key={etiqueta}><dt>{etiqueta}</dt><dd>{valor}</dd></div>)}</dl>
        {editable && !modo && <div className="ds-actions">
          <Button onClick={() => { setImporte(String(contrato.importe_vigente)); setMotivo(''); setError(''); setModo('modificar'); }}>Modificar importe</Button>
          <Button variant="critical" onClick={() => { setMotivo(''); setConfirmado(false); setError(''); setModo('anular'); }}>Anular contratación</Button>
        </div>}
        {editable && modo && <form className="contract-inline-editor" onSubmit={(event) => { event.preventDefault(); void confirmarCambio(); }}>
          <h3>{modo === 'modificar' ? 'Modificar importe' : 'Anular contratación'}</h3>
          {modo === 'modificar' ? <>
            <Field label="Nuevo importe contratado">{(props) => <input {...props} required type="number"
              min={Number(contrato.importe_op_validas)} step="0.01" disabled={procesando} value={importe} onChange={(event) => setImporte(event.target.value)} />}</Field>
            <p>Saldo propuesto <strong>{saldoPropuesto}</strong></p>
          </> : <p>Solo puede anularse si no tiene Liquidaciones válidas asociadas. La operación se conserva en el historial.</p>}
          <Field label="Motivo obligatorio">{(props) => <textarea {...props} required maxLength={4000} disabled={procesando}
            value={motivo} onChange={(event) => setMotivo(event.target.value)} />}</Field>
          {modo === 'anular' && <Checkbox checked={confirmado} disabled={procesando} onChange={(event) => setConfirmado(event.target.checked)}>Confirmo la anulación de esta contratación.</Checkbox>}
          <div className="ds-actions"><Button variant="neutral" disabled={procesando} onClick={() => { setModo(null); setError(''); }}>Cancelar</Button>
            <Button type="submit" variant={modo === 'anular' ? 'critical' : 'primary'} disabled={procesando || (modo === 'anular' && !confirmado)}>
              {procesando ? 'Guardando…' : modo === 'modificar' ? 'Guardar modificación' : 'Confirmar anulación'}
            </Button></div>
        </form>}
      </> },
      { id: 'op', label: 'Liquidaciones de Pago', content: <CompactTable caption="Liquidación vinculadas a la contratación">
        <thead><tr>{['Liquidación de Pago', 'Documento', 'Importe bruto', 'Estado'].map((campo) => <th key={campo} scope="col">{campo}</th>)}</tr></thead>
        <tbody>{ordenes.length ? ordenes.map((op) => <tr key={op.id}>
          <td>{normalizarNumeroOP(op.numero_op)}</td><td>{op.nombre_archivo}</td>
          <td className="ds-amount">{op.importe_bruto_op == null ? '—' : dinero(op.importe_bruto_op)}</td>
          <td>{op.estado_op === 'INVALIDADA' ? 'Invalidada' : op.estado_op === 'VIGENTE' && op.numero_op ? 'Vigente' : 'Pendiente de identificación'}</td>
        </tr>) : <tr><td colSpan={4}>Sin órdenes de pago vinculadas.</td></tr>}</tbody>
      </CompactTable> },
      { id: 'historial', label: 'Modificaciones', content: historialActual?.error
        ? <><Notice tone="danger" title={historialActual.error} /><Button onClick={() => setHistorial(undefined)}>Reintentar</Button></>
        : !historialActual ? <p role="status">Consultando modificaciones…</p>
        : <CompactTable caption="Historial de modificaciones contractuales">
          <thead><tr>{['Fecha y hora', 'Importe anterior', 'Importe nuevo', 'Motivo', 'Responsable'].map((campo) => <th key={campo} scope="col">{campo}</th>)}</tr></thead>
          <tbody>{historialActual.items?.length ? historialActual.items.map((evento) => <tr key={evento.id}>
            <td>{formatearFechaHoraArgentina(evento.fecha_hora, true)}</td>
            <td className="ds-amount">{dinero(evento.importe_anterior)}</td><td className="ds-amount">{dinero(evento.importe_nuevo)}</td>
            <td>{evento.motivo}</td><td>{evento.usuario || evento.usuario_id || 'Sin informar'}</td>
          </tr>) : <tr><td colSpan={5}>No hay modificaciones contractuales registradas.</td></tr>}</tbody>
        </CompactTable> },
    ]} />
  </Modal>;
}
