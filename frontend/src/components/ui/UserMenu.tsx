import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, UserRound } from 'lucide-react';
import { Button } from './index';

export function UserMenu({ name, role, onLogout }: { name: string; role: string; onLogout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const parts = name.trim().split(/\s+/);
  const abbreviation = parts.length > 1 ? `${parts[0]} ${parts.at(-1)?.charAt(0)}.` : parts[0] || 'Usuario';

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  async function logout() {
    setPending(true);
    setError(false);
    try {
      await onLogout();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return <div className="ds-user-menu" ref={root}
    onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }}>
    <Button ref={trigger} aria-label={`Menú de usuario de ${name}`} aria-expanded={open} aria-controls={panelId}
      onClick={() => setOpen((previous) => !previous)}>
      <UserRound aria-hidden="true" /><span className="ds-user-short-name">{abbreviation}</span><ChevronDown aria-hidden="true" />
    </Button>
    <div id={panelId} className="ds-user-panel" hidden={!open}>
      <strong>{name}</strong>
      <p>{role.replaceAll('_', ' ')}</p>
      <Button variant="neutral" disabled={pending} onClick={() => void logout()}>{pending ? 'Cerrando sesión…' : 'Cerrar sesión'}</Button>
      {error && <p role="alert">No se pudo cerrar la sesión. Volvé a intentar.</p>}
    </div>
  </div>;
}
