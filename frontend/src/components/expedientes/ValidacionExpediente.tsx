import type { ReactNode } from 'react';
import { Circle, CircleCheck, CircleX, TriangleAlert } from 'lucide-react';
import { formatearFechaHoraArgentina } from '../../utils/fechas';
import { estadoValidacionVista, progresoControles, type ControlAdministrativo } from '../../utils/validacionVista';
import { Button, Checkbox, Field, Modal, Notice } from '../ui';

const identificacion = new Set(['Expediente interno', 'Establecimiento', 'Objeto']);

const etiquetas: Record<ReturnType<typeof estadoValidacionVista>, string> = {
  VIGENTE: 'Validación administrativa vigente',
  REVALIDAR: 'Revalidación administrativa requerida',
  COMPLETO_SIN_VALIDAR: 'Checklist completo sin validación registrada',
  CONTROLES_PENDIENTES: 'Controles pendientes',
  CONSULTANDO: 'Consultando la validación administrativa…',
  ERROR: 'No se pudo confirmar el estado de la validación administrativa',
  SIN_CONTROLES: 'Resultado de los controles no disponible',
  HISTORICA: 'Validación administrativa histórica',
};

export function ValidacionExpediente({ estado, controles, consultaControles, terminal, registro, motivoInvalidacion,
  fechaInvalidacion, acciones, onConsultar, onReintentarVigencia }: {
  estado: ReturnType<typeof estadoValidacionVista>; controles?: readonly ControlAdministrativo[];
  consultaControles: 'CONSULTANDO' | 'ERROR' | 'LISTA';
  terminal: boolean; registro?: { fecha?: string | null; usuario?: string | null; motivo?: string | null };
  motivoInvalidacion?: string | null; fechaInvalidacion?: string | null; acciones?: ReactNode;
  onConsultar: () => void;
  onReintentarVigencia?: () => void;
}) {
  const progreso = controles ? progresoControles(controles) : null;
  return <section id="expediente-validacion" className="card c-validacion expediente-scroll-target">
    <div className="c-validacion-heading">
      <h3>Checklist administrativo</h3>
      {progreso && <div className="c-validacion-progress">
        <span><strong>{progreso.completos} de {progreso.total}</strong> controles aplicables completos</span>
        {progreso.total > 0 && <progress aria-label="Controles administrativos completos" value={progreso.completos} max={progreso.total} />}
      </div>}
    </div>
    <Notice title={etiquetas[estado]} tone={estado === 'VIGENTE' ? 'success' : estado === 'REVALIDAR' || estado === 'CONTROLES_PENDIENTES' ? 'warning' : estado === 'ERROR' ? 'danger' : 'info'}>
      {terminal && <span>Consulta de solo lectura.</span>}
      {estado === 'REVALIDAR' && motivoInvalidacion && <p>{motivoInvalidacion === 'Carga de OP posterior a la validación administrativa'
        ? 'Incorporación de Liquidación de Pago posterior a la validación administrativa'
        : motivoInvalidacion}</p>}
      {fechaInvalidacion && <p>Invalidación: {formatearFechaHoraArgentina(fechaInvalidacion, true)}</p>}
      {registro && (registro.fecha || registro.usuario || registro.motivo) && <dl className="c-validacion-record">
        {registro.fecha && <div><dt>Registrada</dt><dd>{formatearFechaHoraArgentina(registro.fecha)}</dd></div>}
        {registro.usuario && <div><dt>Responsable</dt><dd>{registro.usuario}</dd></div>}
        {registro.motivo && <div><dt>Motivo de la validación observada</dt><dd>{registro.motivo}</dd></div>}
      </dl>}
      {estado === 'ERROR' && onReintentarVigencia && <Button onClick={onReintentarVigencia}>Reintentar consulta de vigencia</Button>}
    </Notice>
    {consultaControles === 'CONSULTANDO' && <p role="status">Consultando controles…</p>}
    {consultaControles === 'ERROR' && <Notice title="No se pudieron consultar los controles" tone="danger">
      <Button onClick={onConsultar}>Reintentar consulta</Button>
    </Notice>}
    {controles && <div className="c-validacion-columns">
      <GrupoControles titulo="Identificación y datos del expediente" items={controles.filter(({ control }) => identificacion.has(control))} />
      <GrupoControles titulo="Controles documentales y fiscales" items={controles.filter(({ control }) => !identificacion.has(control))} />
    </div>}
    {!terminal && acciones && <div className="c-validacion-actions">{acciones}</div>}
  </section>;
}

function GrupoControles({ titulo, items }: { titulo: string; items: readonly ControlAdministrativo[] }) {
  if (!items.length) return null;
  return <section>
    <h4>{titulo}</h4>
    <ul className="c-validacion-list">{items.map(({ control, estado, observacion }, index) => {
      const [Icono, etiqueta] = estado === 'OK' ? [CircleCheck, 'Completo'] : estado === 'ERROR' ? [CircleX, 'Bloqueante']
        : estado === 'NO_APLICA' ? [Circle, 'No aplica'] : [TriangleAlert, 'Pendiente'];
      return <li key={`${control}-${index}`}>
        <Icono className={`c-control-${estado.toLowerCase()}`} size={17} aria-hidden="true" />
        <div><strong>{control}</strong>{observacion && estado !== 'OK' && <small>{observacion}</small>}</div>
        <span>{etiqueta}</span>
      </li>;
    })}</ul>
  </section>;
}

const camposFisicos = [
  ['factura', 'Facturas verificadas en expediente físico'],
  ['remito_conformidad', 'Remito / conformidad / acta de recepción obrante'],
  ['cae', 'CAE verificado'],
  ['arca', 'Constancia ARCA obrante'],
  ['arba', 'Certificado Fiscal ARBA obrante'],
] as const;

export type ChecklistFisico = Record<typeof camposFisicos[number][0], boolean> & { observaciones?: string | null };

export const checklistFisicoVacio: ChecklistFisico = { factura: false, remito_conformidad: false, cae: false, arca: false, arba: false, observaciones: '' };

export function ChecklistFisicoModal({ open, datos, onChange, onCerrar, onGuardar, guardando, error }: {
  open: boolean; datos: ChecklistFisico; onChange: (datos: ChecklistFisico) => void;
  onCerrar: () => void; onGuardar: () => void; guardando: boolean; error?: string;
}) {
  return <Modal title="Checklist de existencia física" wide className="c-validacion-modal" open={open} onRequestClose={onCerrar}>
    <p className="muted">Marcá los documentos que obran físicamente en el expediente papel. Esto acredita la evidencia sin cargar el PDF.</p>
    {error && <Notice title={error} tone="danger" />}
    <form className="c-checklist-form" onSubmit={(event) => { event.preventDefault(); onGuardar(); }}>
      <div className="c-validacion-columns">
        {camposFisicos.map(([campo, texto]) => <Checkbox key={campo} checked={datos[campo]} disabled={guardando}
          onChange={(event) => onChange({ ...datos, [campo]: event.target.checked })}>{texto}</Checkbox>)}
      </div>
      <Field label="Observaciones del operador">{(props) => <textarea {...props} value={datos.observaciones || ''} disabled={guardando}
        onChange={(event) => onChange({ ...datos, observaciones: event.target.value })} />}</Field>
      <div className="ds-actions">
        <Button variant="neutral" onClick={onCerrar} disabled={guardando}>Cancelar</Button>
        <Button variant="primary" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar checklist'}</Button>
      </div>
    </form>
  </Modal>;
}
