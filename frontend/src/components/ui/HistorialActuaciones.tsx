import { Fragment, useId, useState } from 'react';
import { ArrowDown, ArrowUp, Circle, CircleX, Lock, Pencil, Unlock } from 'lucide-react';
import { Button, CompactTable, Field } from './index';
import { formatearCUIT } from '../../utils/cuit';
import { formatearFechaArgentina, formatearFechaHoraArgentina } from '../../utils/fechas';
import { formatearMonedaARS } from '../../utils/moneda.mjs';
import {
  etiquetaHistorial, filtrosVacios, seleccionarActuaciones, soloFecha, tipoActuacion,
  type EventoHistorial, type ReferenciaHistorial,
} from '../../utils/historial';

const etiquetas: Record<string, string> = {
  EXPEDIENTE_REABIERTO: 'Reapertura de expediente',
  EXPEDIENTE_CERRADO: 'Cierre de expediente',
  EXPEDIENTE_ARCHIVADO: 'Archivo de expediente',
  OP_INVALIDADA: 'Liquidación de Pago invalidada',
  CONTROL_PROVEEDOR_OP: 'Control administrativo del proveedor',
  ACTUACION_ADMINISTRATIVA: 'Actuación administrativa',
};

const datosVisibles: Record<string, string> = {
  motivo: 'Motivo', resultado: 'Resultado', fecha_administrativa: 'Fecha administrativa',
  registrado_en: 'Fecha y hora de registro', valor_anterior: 'Valor anterior', valor_nuevo: 'Valor nuevo',
  importe_anterior: 'Importe anterior', importe_nuevo: 'Importe nuevo', importe_bruto: 'Importe bruto',
  importe_original: 'Importe original', importe_vigente: 'Importe vigente', importe: 'Importe',
  proveedor: 'Proveedor', proveedor_razon_social: 'Proveedor', proveedor_anterior: 'Proveedor anterior',
  proveedor_cuit: 'CUIT del proveedor', cuit_seleccionado: 'CUIT seleccionado', cuit_detectado: 'CUIT detectado',
  observaciones: 'Observaciones', observacion: 'Observación', estado_retorno: 'Estado de retorno',
  cierre_anterior_fecha: 'Fecha del cierre anterior', cierre_anterior_usuario: 'Responsable del cierre anterior',
};

function presentarDato(clave: string, valor: string | number | boolean) {
  if (clave.includes('cuit')) return formatearCUIT(String(valor));
  if (clave.startsWith('importe') && (typeof valor === 'number'
    || (typeof valor === 'string' && /^-?\d+(\.\d+)?$/.test(valor)))) return formatearMonedaARS(Number(valor));
  if (clave === 'registrado_en') return formatearFechaHoraArgentina(String(valor), true);
  if (clave === 'fecha_administrativa') return formatearFechaArgentina(String(valor));
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (clave === 'resultado' || clave === 'estado_retorno') return etiquetaHistorial(String(valor));
  return valor;
}

function marcaActuacion(tipo: string) {
  if (/INVALIDAD|ANULAD/.test(tipo)) return { Icono: CircleX, tono: 'invalidacion' };
  if (/MODIFICAD|CORREGID/.test(tipo)) return { Icono: Pencil, tono: 'modificacion' };
  if (tipo === 'EXPEDIENTE_REABIERTO') return { Icono: Unlock, tono: 'reapertura' };
  if (/CERRADO|ARCHIVADO/.test(tipo)) return { Icono: Lock, tono: 'cierre' };
  return { Icono: Circle, tono: 'ordinaria' };
}

function presentarDescripcion(texto: string) {
  return texto
    .replace(/(\bimporte(?: anterior| nuevo| original| vigente| bruto)?\s*:?\s*)(-?\d+(?:\.\d{1,2})?)(?![\d,]|\.\d)/gi,
      (_, etiqueta, importe) => etiqueta + formatearMonedaARS(importe))
    .replace(/(\bCUIT\s*:?\s*)(\d{11})\b/gi, (_, etiqueta, cuit) => etiqueta + formatearCUIT(cuit));
}

function DetalleActuacion({ evento, referencias, onConsultar }: {
  evento: EventoHistorial;
  referencias: ReferenciaHistorial[];
  onConsultar?: (referencia: ReferenciaHistorial, boton: HTMLButtonElement) => void;
}) {
  const datos = Object.entries(evento.metadatos).filter(([, valor]) => valor != null && valor !== '');
  return <div className="ds-history-detail">
    {evento.descripcion && <p>{presentarDescripcion(evento.descripcion)}</p>}
    <dl>{datos.filter(([clave]) => Object.hasOwn(datosVisibles, clave)).map(([clave, valor]) =>
      <div key={clave}><dt>{datosVisibles[clave]}</dt><dd>{presentarDato(clave, valor!)}</dd></div>)}</dl>
    {referencias.some(({ id }) => id) && onConsultar && <div className="ds-actions">
      {referencias.filter(({ id }) => id).map((referencia) =>
        <Button key={referencia.tipo} onClick={(event) => onConsultar(referencia, event.currentTarget)}>
          Consultar {referencia.etiqueta}
        </Button>)}
    </div>}
    <details><summary>Datos técnicos</summary><dl>
      <div><dt>Entidad de origen</dt><dd>{evento.entidad_origen} · {evento.entidad_origen_id}</dd></div>
      {evento.documento_op_id && <div><dt>Código documental de la Liquidación de Pago</dt><dd>{evento.documento_op_id}</dd></div>}
      {datos.filter(([clave]) => !Object.hasOwn(datosVisibles, clave)).map(([clave, valor]) =>
        <div key={clave}><dt>{etiquetaHistorial(clave)}</dt><dd>{presentarDato(clave, valor!)}</dd></div>)}
    </dl></details>
  </div>;
}

export function HistorialActuaciones({ eventos, titulo, ancla, referenciasDe, onConsultar }: {
  eventos: EventoHistorial[];
  titulo: string;
  ancla?: string;
  referenciasDe: (evento: EventoHistorial) => ReferenciaHistorial[];
  onConsultar?: (referencia: ReferenciaHistorial, boton: HTMLButtonElement) => void;
}) {
  const id = useId();
  const [filtros, setFiltros] = useState(filtrosVacios);
  const [recientes, setRecientes] = useState(true);
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set());
  const tipos = [...new Set(eventos.map(tipoActuacion))]
    .map((tipo) => ({ tipo, etiqueta: etiquetas[tipo] || etiquetaHistorial(tipo) }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));
  const filas = seleccionarActuaciones(eventos.map((evento) => ({ evento, referencias: referenciasDe(evento) })), filtros, recientes);
  const actualizar = (campo: keyof typeof filtros, valor: string) => setFiltros((prev) => ({ ...prev, [campo]: valor }));
  const periodoInvalido = Boolean(filtros.desde && filtros.hasta && filtros.desde > filtros.hasta);
  const IconoOrden = recientes ? ArrowDown : ArrowUp;

  return <section id={ancla} className="card ds-history expediente-scroll-target" aria-label={titulo}>
    <div className="ds-history-filters">
      <Field label="Buscar actuaciones">{(props) =>
        <input {...props} type="search" value={filtros.consulta} onChange={(e) => actualizar('consulta', e.target.value)} />}</Field>
      <Field label="Tipo de actuación">{(props) =>
        <select {...props} value={filtros.tipo} onChange={(e) => actualizar('tipo', e.target.value)}>
          <option value="">Todos</option>{tipos.map(({ tipo, etiqueta }) => <option key={tipo} value={tipo}>{etiqueta}</option>)}
        </select>}</Field>
      <Field label="Desde">{(props) => <input {...props} type="date" value={filtros.desde}
        onChange={(e) => actualizar('desde', e.target.value)} />}</Field>
      <Field label="Hasta" error={periodoInvalido ? 'Debe ser igual o posterior a Desde.' : undefined}>{(props) =>
        <input {...props} type="date" value={filtros.hasta} onChange={(e) => actualizar('hasta', e.target.value)} />}</Field>
      <Button variant="neutral" onClick={() => setFiltros(filtrosVacios)}
        disabled={!Object.values(filtros).some(Boolean)}>Limpiar filtros</Button>
    </div>
    <p role="status" className="ds-history-count">{filas.length} de {eventos.length} actuaciones</p>
    <CompactTable caption={titulo}>
      <thead><tr>
        <th scope="col" aria-sort={recientes ? 'descending' : 'ascending'}>
          <Button onClick={() => setRecientes(!recientes)} aria-label={recientes ? 'Fecha y hora, ordenar de más antigua a más reciente' : 'Fecha y hora, ordenar de más reciente a más antigua'}>
            Fecha y hora <IconoOrden size={14} aria-hidden="true" />
          </Button>
        </th>
        <th scope="col">Actuación</th><th scope="col">Referencia relacionada</th><th scope="col">Responsable</th><th scope="col">Detalle</th>
      </tr></thead>
      <tbody>
        {filas.map(({ evento, referencias, indice }) => {
          const clave = String(evento.metadatos.historial_id ?? JSON.stringify([
            evento.tipo, evento.entidad_origen, evento.entidad_origen_id, evento.fecha_hora,
          ])) + ':' + indice;
          const detalle = `${id}-${indice}`;
          const abierta = abiertas.has(clave);
          const { Icono, tono } = marcaActuacion(tipoActuacion(evento));
          return <Fragment key={clave}>
            <tr>
              <td><time dateTime={soloFecha(evento) ? evento.fecha_hora.slice(0, 10) : evento.fecha_hora}>
                {soloFecha(evento) ? formatearFechaArgentina(evento.fecha_hora) : formatearFechaHoraArgentina(evento.fecha_hora)}
              </time>{soloFecha(evento) && <small className="ds-history-precision">Sin hora registrada</small>}</td>
              <th scope="row"><span className={`ds-history-event ds-history-${tono}`}>
                <Icono size={15} aria-hidden="true" /><span>{evento.titulo}</span></span></th>
              <td>{referencias.length ? referencias.map(({ tipo, etiqueta }) => <div key={tipo}>{etiqueta}</div>) : '—'}</td>
              <td>{evento.usuario || 'No registrado'}</td>
              <td><Button aria-controls={detalle} aria-expanded={abierta}
                onClick={() => setAbiertas((prev) => {
                  const cambios = new Set(prev);
                  if (cambios.has(clave)) cambios.delete(clave); else cambios.add(clave);
                  return cambios;
                })}>{abierta ? 'Ocultar' : 'Ver detalle'}</Button></td>
            </tr>
            <tr id={detalle} hidden={!abierta}><td colSpan={5}>
              {abierta && <DetalleActuacion evento={evento} referencias={referencias} onConsultar={onConsultar} />}
            </td></tr>
          </Fragment>;
        })}
        {!filas.length && <tr><td colSpan={5}>{eventos.length ? 'Sin coincidencias para los filtros seleccionados.' : 'Sin actuaciones registradas.'}</td></tr>}
      </tbody>
    </CompactTable>
  </section>;
}
