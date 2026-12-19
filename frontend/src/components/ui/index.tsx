import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { CircleCheck } from 'lucide-react';

type Tone = 'info' | 'success' | 'warning' | 'danger';

export function SectionHeader({ title, detail, actions }: { title: string; detail?: ReactNode; actions?: ReactNode }) {
  return <header className="ds-header">
    <div><h2>{title}</h2>{detail && <div>{detail}</div>}</div>
    {actions && <div className="ds-actions">{actions}</div>}
  </header>;
}

export function EconomicIndicators({ items }: { items: readonly { id: string; label: string; value: string }[] }) {
  return <dl className="ds-indicators">{items.map(({ id, label, value }) =>
    <div key={id}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>;
}

export function Stages({ items }: { items: readonly {
  id: string; label: string; status: 'Completa' | 'En curso' | 'Pendiente' | 'Bloqueada' | 'Requiere atención' | 'No aplica';
}[] }) {
  return <ol className="ds-stages">{items.map(({ id, label, status }) =>
    <li key={id} aria-current={status === 'En curso' ? 'step' : undefined}
      className={status === 'Completa' ? 'ds-stage-complete'
        : status === 'Bloqueada' || status === 'Requiere atención' ? 'ds-stage-warning' : undefined}>
      <strong>{label}</strong>
      <span>{status === 'Completa' && <CircleCheck size={15} aria-hidden="true" />} {status}</span>
    </li>
  )}</ol>;
}

type Tab<Id extends string> = { id: Id; label: string; content: ReactNode; count?: number; panelTabIndex?: 0 | -1 };

function DeferredPanel({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return active || visited ? children : null;
}

export function Tabs<Id extends string>({ label, items, active, onChange, defer = false }: {
  label: string; items: readonly Tab<Id>[]; active: Id; onChange: (id: Id) => void; defer?: boolean;
}) {
  const prefix = useId();
  return <>
    <div className="ds-tabs" role="tablist" aria-label={label}>{items.map((item, index) =>
      <button key={item.id} type="button" role="tab" id={`${prefix}-tab-${item.id}`}
        aria-controls={`${prefix}-panel-${item.id}`} aria-selected={item.id === active}
        aria-label={item.count === undefined ? undefined : `${item.label} (${item.count})`}
        tabIndex={item.id === active ? 0 : -1} onClick={() => onChange(item.id)}
        onKeyDown={(event) => {
          const next = new Map([['ArrowLeft', index - 1], ['ArrowRight', index + 1],
            ['Home', 0], ['End', items.length - 1]]).get(event.key);
          if (next === undefined) return;
          event.preventDefault();
          const target = items[(next + items.length) % items.length];
          onChange(target.id);
          event.currentTarget.ownerDocument.getElementById(`${prefix}-tab-${target.id}`)?.focus();
        }}>{item.label}{item.count !== undefined && <span className="ds-tab-count">{item.count}</span>}</button>
    )}</div>
    {items.map((item) => <section key={item.id} role="tabpanel" id={`${prefix}-panel-${item.id}`}
      aria-labelledby={`${prefix}-tab-${item.id}`} hidden={item.id !== active} tabIndex={item.panelTabIndex ?? 0}>
      {defer ? <DeferredPanel active={item.id === active}>{item.content}</DeferredPanel> : item.content}
    </section>)}
  </>;
}

export function CompactTable({ caption, children }: { caption: string; children: ReactNode }) {
  return <div className="ds-table-wrap" role="region" aria-label={caption} tabIndex={0}>
    <table className="ds-table"><caption>{caption}</caption>{children}</table>
  </div>;
}

export function Notice({ title, tone = 'info', children }: { title: string; tone?: Tone; children?: ReactNode }) {
  const variant = { info: '', success: 'ok', warning: 'warning', danger: 'error' }[tone];
  return <div className={`notice ${variant}`} role={tone === 'danger' ? 'alert' : 'status'}>
    <strong>{title}</strong>{children && <div>{children}</div>}
  </div>;
}

export function Button({ variant = 'secondary', type = 'button', className = '', ...props }:
  ComponentPropsWithRef<'button'> & { variant?: 'primary' | 'secondary' | 'neutral' | 'critical' }) {
  return <button {...props} type={type} className={`ds-button ds-button--${variant} ${className}`} />;
}

export function Modal({ title, open, onRequestClose, wide, className, children }: {
  title: string; open: boolean; onRequestClose: () => void; wide?: boolean; className?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-modal-initial-focus]')?.focus({ preventScroll: true });
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className={['modal-card ds-modal', wide && 'ds-modal-wide', className].filter(Boolean).join(' ')} aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); onRequestClose(); }}>
    <h2 id={titleId}>{title}</h2>
    {children}
  </dialog>;
}

export function Field({ label, help, error, children }: {
  label: string; help?: string; error?: string;
  children: (control: { id: string; 'aria-describedby'?: string; 'aria-invalid': boolean }) => ReactNode;
}) {
  const id = useId();
  const descriptions = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ');
  return <div className="ds-field">
    <label htmlFor={id}>{label}</label>
    {children({ id, 'aria-describedby': descriptions || undefined, 'aria-invalid': Boolean(error) })}
    {help && <small id={`${id}-help`}>{help}</small>}
    {error && <small id={`${id}-error`} className="ds-field-error">{error}</small>}
  </div>;
}

export function Checkbox({ children, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> & { children: ReactNode }) {
  return <label className="checkbox-row ds-checkbox"><input {...props} type="checkbox" /><span>{children}</span></label>;
}
