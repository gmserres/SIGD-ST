import { useLayoutEffect, useState, type ReactNode } from 'react';
import { Button, Modal, Tabs } from '../ui';

import type { SeccionDisposicion } from '../../utils/navegacionExpediente';

export function ModalDisposicion({ titulo, open, onCerrar, procesando, acciones, accionesTexto, avisos, general, texto, formalizacion, protegerSalidaTexto, seccionInicial = 'general', seccionSolicitada, alMostrarSeccion }: {
  titulo: string; open: boolean; onCerrar: () => void; procesando?: boolean; acciones?: ReactNode; accionesTexto?: ReactNode;
  avisos?: ReactNode; general: ReactNode; texto: ReactNode; formalizacion: ReactNode;
  seccionInicial?: SeccionDisposicion;
  seccionSolicitada?: { seccion: SeccionDisposicion };
  alMostrarSeccion?: (seccion: SeccionDisposicion) => void;
  protegerSalidaTexto?: (continuar: () => void) => void;
}) {
  const [seccion, setSeccion] = useState(seccionInicial);
  useLayoutEffect(() => {
    if (open) setSeccion(seccionInicial);
  }, [open, seccionInicial]);
  useLayoutEffect(() => {
    if (open && seccionSolicitada) setSeccion(seccionSolicitada.seccion);
  }, [open, seccionSolicitada]);
  useLayoutEffect(() => {
    if (open) alMostrarSeccion?.(seccion);
  }, [open, seccion, alMostrarSeccion]);
  const contenido = (panel: ReactNode) => <>{avisos && <div className="d-modal-avisos">{avisos}</div>}{panel}</>;
  return <Modal title={titulo} wide open={open} onRequestClose={() => { if (!procesando) onCerrar(); }} className={seccion === 'texto' ? 'd-modal d-modal-texto' : 'd-modal'}>
    <div className="d-modal-tools ds-actions">{acciones}
      <Button variant="neutral" disabled={procesando} data-modal-initial-focus onClick={onCerrar}>Cerrar</Button>
    </div>
    <Tabs label="Detalle de la disposición" active={seccion} onChange={(destino) => {
      if (destino === seccion) return;
      if (seccion === 'texto' && protegerSalidaTexto) protegerSalidaTexto(() => setSeccion(destino));
      else setSeccion(destino);
    }} items={[
      { id: 'general', label: 'General', content: contenido(general) },
      { id: 'texto', label: 'Texto de la disposición', content: contenido(texto) },
      { id: 'formalizacion', label: 'Formalización', content: contenido(formalizacion) },
    ]} />
    {seccion === 'texto' && accionesTexto}
  </Modal>;
}

export function DatosDisposicion({ datos }: { datos: [string, string | null | undefined][] }) {
  return <dl className="e33-contract-data">{datos.map(([campo, valor]) => <div key={campo}><dt>{campo}</dt><dd>{valor || 'No registrado'}</dd></div>)}</dl>;
}
