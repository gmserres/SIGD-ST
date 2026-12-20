import { useEffect, useState, type ReactNode } from 'react';
import { apiRequest } from '../../api/apiError';
import { ausenciaDatoOP, estadoDocumento, filtrarDocumentos, importeOPComputable, destinoDocumento, type DocumentoListado } from '../../utils/documentosExpediente';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from '../../utils/fechas';
import { normalizarNumeroOP } from '../../utils/identidadOP';
import { formatearMonedaARS } from '../../utils/moneda.mjs';
import { Button, CompactTable, Field, Modal, Notice, Tabs } from '../ui';

const estados = {
  INCORPORADO: ['Incorporado', 'blue'],
  VIGENTE: ['Vigente', 'green'],
  PENDIENTE_IDENTIFICACION: ['Identificación pendiente', 'yellow'],
  INVALIDADA: ['Invalidada', 'red'],
} as const;

const tipoVisible = (tipo: string) => tipo === 'OP' ? 'Liquidación de Pago' : tipo.replaceAll('_', ' ');

type Consulta = 'vista' | 'descarga';
type DocumentoDetalle = DocumentoListado & {
  fecha_carga: string; motivo_invalidacion_op?: string | null; invalidada_en?: string | null;
};
type Fila<T> = { documento: T; contrato?: string; disposicion?: string; estadoEconomico?: string };

export function TablaDocumentosExpediente<T extends DocumentoDetalle>({ filas, onAbrir, onArchivo, historico }: {
  filas: Fila<T>[]; onAbrir: (doc: T) => void; onArchivo: (doc: T, modo: Consulta) => void; historico: boolean;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('');
  const tipos = [...new Set(filas.map(({ documento }) => documento.tipo))].sort();
  const visibles = new Set(filtrarDocumentos(filas.map(({ documento }) => documento), busqueda, tipo, estado).map(({ id }) => id));
  return <>
    <div className="b1-document-filters">
      <Field label="Buscar documento">{(props) => <input {...props} type="search" placeholder="Número o nombre"
        value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />}</Field>
      <Field label="Tipo de documento">{(props) => <select {...props} value={tipo} onChange={(e) => setTipo(e.target.value)}>
        <option value="">Todos</option>{tipos.map((item) => <option key={item} value={item}>{tipoVisible(item)}</option>)}
      </select>}</Field>
      <Field label="Estado documental">{(props) => <select {...props} value={estado} onChange={(e) => setEstado(e.target.value)}>
        <option value="">Todos</option>{Object.entries(estados).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
      </select>}</Field>
    </div>
    <CompactTable caption="Documentación del expediente">
      <thead><tr>{['Documento', 'Contratación', 'Importe bruto', 'Estado documental y económico', 'Disposición', 'Acciones'].map((label) =>
        <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>
        {filas.filter(({ documento }) => visibles.has(documento.id)).map(({ documento, contrato, disposicion, estadoEconomico }) => {
          const estadoActual = estadoDocumento(documento);
          const [label, tono] = estados[estadoActual];
          const esOP = documento.tipo === 'OP';
          return <tr key={documento.id} className={estadoActual === 'INVALIDADA' ? 'b1-invalid-document' : undefined}>
            <td><strong>{tipoVisible(documento.tipo)}{esOP ? ` · ${documento.numero_op?.trim() ? normalizarNumeroOP(documento.numero_op) : ausenciaDatoOP(documento, historico)}` : ''}</strong>
              <small>{documento.nombre_archivo}</small></td>
            <td>{esOP ? contrato || 'Sin vincular' : 'No aplica'}</td>
            <td className="ds-amount">{documento.importe_bruto_op == null ? ausenciaDatoOP(documento, historico) : formatearMonedaARS(documento.importe_bruto_op)}
              {esOP && !importeOPComputable(documento) && <small>No computable</small>}</td>
            <td><span className={`badge ${tono}`}>{label}</span>{estadoEconomico && <small>{estadoEconomico}</small>}</td>
            <td>{disposicion || '—'}</td>
            <td><div className="b1-document-actions">
              <Button id={destinoDocumento(documento.id)} aria-label={`Ver detalle de ${documento.nombre_archivo}`} onClick={() => onAbrir(documento)}>Ver detalle</Button>
              <Button aria-label={`Vista previa de ${documento.nombre_archivo}`} onClick={() => onArchivo(documento, 'vista')}>Vista previa</Button>
              <Button aria-label={`Descargar ${documento.nombre_archivo}`} onClick={() => onArchivo(documento, 'descarga')}>Descargar</Button>
            </div></td>
          </tr>;
        })}
        {!visibles.size && <tr><td colSpan={6}>{filas.length ? 'Sin coincidencias para los filtros seleccionados.' : 'No hay documentos incorporados.'}</td></tr>}
      </tbody>
    </CompactTable>
  </>;
}

type Evidencia = {
  documentos_comerciales: { tipo: string; letra: string; numero: string; fecha: string; importe: number | string }[];
  retenciones: { concepto: string; importe: number | string }[];
  bloqueos_deterministicos?: string[];
  importe_total_retenciones?: number | string | null;
  importe_neto?: number | string | null;
};

export function DetalleDocumentoExpediente({ documento, expedienteId, revision, open, onCerrar, onArchivo,
  control, bloqueos, responsableInvalidacion, disposicion, mensaje, tamanio, historico, contrato, destinoOperativo }: {
  documento: DocumentoDetalle; expedienteId: string; revision: number; open: boolean; onCerrar: () => void;
  onArchivo: (modo: Consulta) => void; control?: ReactNode; bloqueos: string[];
  responsableInvalidacion?: string | null; disposicion?: ReactNode; mensaje?: ReactNode; tamanio: string; historico: boolean;
  contrato?: { objeto: string; proveedor: string; cuit: string };
  destinoOperativo?: { seccion: 'analisis' | 'proveedor' } | null;
}) {
  const [tab, setTab] = useState<'general' | 'control' | 'evidencias'>('general');
  const [consulta, setConsulta] = useState<{ revision: number; datos?: Evidencia; error?: string }>();
  const esOP = documento.tipo === 'OP';
  const estado = estadoDocumento(documento);
  const invalida = estado === 'INVALIDADA';
  useEffect(() => {
    if (open && esOP && destinoOperativo) setTab('control');
  }, [open, esOP, destinoOperativo]);
  useEffect(() => {
    if (!open || destinoOperativo?.seccion !== 'proveedor' || tab !== 'control') return;
    const cuadro = requestAnimationFrame(() => {
      const destino = document.getElementById(`control-proveedor-${documento.id}`);
      destino?.focus({ preventScroll: true });
      destino?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(cuadro);
  }, [documento.id, open, destinoOperativo, tab]);
  useEffect(() => {
    if (!esOP || !open || consulta?.revision === revision) return;
    let vigente = true;
    const url = `/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documento.id)}/analisis-op`;
    void apiRequest<Evidencia>(url).then(
      (datos) => { if (vigente) setConsulta({ revision, datos }); },
      (error: unknown) => { if (vigente) setConsulta({ revision, error: error instanceof Error ? error.message : 'No fue posible consultar el análisis.' }); },
    );
    return () => { vigente = false; };
  }, [consulta?.revision, documento.id, esOP, expedienteId, open, revision]);

  const actual = consulta?.revision === revision ? consulta : undefined;
  const motivos = [...new Set([...bloqueos, ...(!invalida ? actual?.datos?.bloqueos_deterministicos ?? [] : [])])];
  const general = <>
    <dl className="e33-contract-data">
      <div><dt>Archivo original</dt><dd>{documento.nombre_archivo}</dd></div>
      <div><dt>Tipo</dt><dd>{tipoVisible(documento.tipo)}</dd></div>
      {esOP && <div><dt>N° de Liquidación de Pago</dt><dd>{documento.numero_op?.trim() ? normalizarNumeroOP(documento.numero_op) : ausenciaDatoOP(documento, historico)}</dd></div>}
      {esOP && <div><dt>Importe bruto de la liquidación</dt><dd>{documento.importe_bruto_op == null ? ausenciaDatoOP(documento, historico) : formatearMonedaARS(documento.importe_bruto_op)}</dd></div>}
      {!invalida && <div><dt>Estado</dt><dd>{estados[estado][0]}</dd></div>}
      <div><dt>Incorporado</dt><dd>{formatearFechaHoraArgentina(documento.fecha_carga)}</dd></div>
      <div><dt>Tamaño</dt><dd>{tamanio}</dd></div>
    </dl>
    {invalida && <dl className="e33-contract-data">
      <div><dt>Motivo de invalidación</dt><dd>{documento.motivo_invalidacion_op || 'No informado'}</dd></div>
      <div><dt>Fecha de invalidación</dt><dd>{formatearFechaHoraArgentina(documento.invalidada_en, true)}</dd></div>
      <div><dt>Responsable</dt><dd>{responsableInvalidacion || 'No informado'}</dd></div>
    </dl>}
  </>;
  const titulo = esOP ? `Liquidación de Pago${documento.numero_op ? ` ${normalizarNumeroOP(documento.numero_op)}` : ''}` : 'Detalle del documento';

  const conAvisos = (contenido: ReactNode) => <>
    {mensaje}
    {invalida && <Notice title="Liquidación invalidada · Excluida de los importes computables" tone="warning" />}
    {motivos.length > 0 && <Notice title="Bloqueos de la Liquidación de Pago" tone="warning"><ul>{motivos.map((item) => <li key={item}>{item}</li>)}</ul></Notice>}
    {contenido}
  </>;
  return <Modal title={titulo} open={open} onRequestClose={onCerrar} wide={esOP} className={esOP ? 'b1-modal b1-modal-liquidacion' : 'b1-modal'}>
    <div className="b1-modal-toolbar ds-actions">
      <Button onClick={() => onArchivo('vista')}>Vista previa</Button>
      <Button onClick={() => onArchivo('descarga')}>Descargar original</Button>
      {disposicion}
      <Button variant="neutral" data-modal-initial-focus onClick={onCerrar}>Cerrar</Button>
    </div>
    {esOP ? <Tabs label="Detalle de la Liquidación de Pago" active={tab} onChange={setTab} defer items={[
      { id: 'general', label: 'General', content: conAvisos(general) },
      { id: 'control', label: 'Control económico y contractual', content: conAvisos(invalida ? <dl className="e33-contract-data">
        <div><dt>Contratación vinculada</dt><dd>{contrato?.objeto || (documento.contratacion_id ? documento.contratacion_id : 'No registrada')}</dd></div>
        {contrato && <><div><dt>Proveedor contratado</dt><dd>{contrato.proveedor}</dd></div>
          <div><dt>CUIT contratado</dt><dd>{contrato.cuit}</dd></div></>}
      </dl> : control || <p>Sin controles adicionales disponibles.</p>) },
      { id: 'evidencias', label: 'Comprobantes y retenciones', content: conAvisos(actual?.error ?
        <><Notice title="Comprobantes y retenciones no disponibles" tone="warning">{invalida ? undefined : actual.error}</Notice>
          <Button onClick={() => setConsulta(undefined)}>Reintentar consulta</Button></>
        : actual?.datos ? <DatosComprobantes datos={actual.datos} /> : <p role="status">Consultando datos del documento…</p>) },
    ]} /> : conAvisos(general)}
  </Modal>;
}

function DatosComprobantes({ datos }: { datos: Evidencia }) {
  return <>
    <CompactTable caption="Comprobantes detectados">
      <thead><tr><th scope="col">Tipo</th><th scope="col">Número</th><th scope="col">Fecha</th><th scope="col">Importe</th></tr></thead>
      <tbody>{datos.documentos_comerciales?.length ? datos.documentos_comerciales.map((item, index) => <tr key={index}>
        <td>{item.tipo} {item.letra}</td><td>{item.numero}</td><td>{formatearFechaArgentina(item.fecha)}</td>
        <td className="ds-amount">{formatearMonedaARS(item.importe)}</td>
      </tr>) : <tr><td colSpan={4}>Sin comprobantes detectados.</td></tr>}</tbody>
    </CompactTable>
    <CompactTable caption="Retenciones detectadas">
      <thead><tr><th scope="col">Concepto</th><th scope="col">Importe</th></tr></thead>
      <tbody>{datos.retenciones?.length ? datos.retenciones.map((item, index) => <tr key={index}>
        <td>{item.concepto}</td><td className="ds-amount">{formatearMonedaARS(item.importe)}</td>
      </tr>) : <tr><td colSpan={2}>Sin retenciones detectadas.</td></tr>}</tbody>
      <tfoot>
        {datos.importe_total_retenciones != null && <tr><th scope="row">Total retenido</th><td className="ds-amount">{formatearMonedaARS(datos.importe_total_retenciones)}</td></tr>}
        {datos.importe_neto != null && <tr><th scope="row">Neto</th><td className="ds-amount">{formatearMonedaARS(datos.importe_neto)}</td></tr>}
      </tfoot>
    </CompactTable>
  </>;
}
