import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { authenticatedFetch } from '../api/auth';
import { API_URL } from '../api/config';
import { Button, Modal } from './ui';

export function useVistaPng(archivo: Blob | null) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const objeto = archivo ? URL.createObjectURL(archivo) : '';
    setUrl(objeto);
    return () => { if (objeto) URL.revokeObjectURL(objeto); };
  }, [archivo]);
  return url;
}

export function RespaldoSuna({ solicitudId, nombre, idSuna }: {
  solicitudId: string;
  nombre: string;
  idSuna: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [archivo, setArchivo] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [escala, setEscala] = useState<number | null>(null);
  const imagen = useRef<HTMLImageElement>(null);
  const marco = useRef<HTMLDivElement>(null);
  const url = useVistaPng(archivo);

  useEffect(() => {
    if (!open) return;
    const control = new AbortController();
    async function cargar() {
      try {
        const res = await authenticatedFetch(`${API_URL}/solicitudes/${encodeURIComponent(solicitudId)}/respaldo-suna`,
          { signal: control.signal });
        if (!res.ok || res.headers.get('Content-Type') !== 'image/png') throw new Error();
        const png = await res.blob();
        if (!png.size) throw new Error();
        if (!control.signal.aborted) setArchivo(png);
      } catch {
        if (!control.signal.aborted) setError('No se pudo recuperar el respaldo SUNA.');
      }
    }
    void cargar();
    return () => control.abort();
  }, [open, solicitudId]);

  function cambiarEscala(factor: number) {
    const img = imagen.current;
    const espacio = marco.current;
    if (!img?.naturalWidth || !espacio) return;
    const ajuste = Math.min(espacio.clientWidth / img.naturalWidth, espacio.clientHeight / img.naturalHeight);
    setEscala((actual) => Math.max(ajuste / 4, Math.min(Math.max(4, ajuste), (actual ?? ajuste) * factor)));
  }

  function cerrar() {
    setOpen(false);
    setArchivo(null);
    setEscala(null);
    setError('');
  }

  return <>
    <button className="small-button" type="button" onClick={() => setOpen(true)}>Ver respaldo SUNA</button>
    {createPortal(
      <Modal title="Respaldo documental SUNA" open={open} onRequestClose={cerrar} wide className="suna-visor">
        <Button className="suna-visor-cerrar" variant="neutral" aria-label="Cerrar visor" onClick={cerrar} data-modal-initial-focus>
          <X aria-hidden="true" />
        </Button>
        <p className="suna-visor-archivo">ID SUNA <strong>{idSuna}</strong> · {nombre}</p>
        <div className="suna-visor-controles">
          <Button disabled={!url} onClick={() => cambiarEscala(0.8)}>Reducir</Button>
          <Button disabled={!url} onClick={() => cambiarEscala(1.25)}>Ampliar</Button>
          <Button disabled={!url} onClick={() => { setEscala(null); marco.current?.scrollTo(0, 0); }}>Ajustar a ventana</Button>
          {url && <a className="ds-button ds-button--secondary" href={url} download={nombre}>Descargar PNG original</a>}
        </div>
        <div className="suna-visor-marco" ref={marco} tabIndex={0} aria-label="Imagen del respaldo">
          {error ? <p role="alert">{error}</p> : !url ? <p role="status">Cargando respaldo…</p> :
            <img ref={imagen} className={escala === null ? 'suna-visor-ajustada' : undefined}
              style={escala === null ? undefined : { width: (imagen.current?.naturalWidth ?? 0) * escala }}
              src={url} alt="Respaldo original de la solicitud SUNA" />}
        </div>
        <div className="actions"><Button onClick={cerrar}>Cerrar</Button></div>
      </Modal>, document.body)}
  </>;
}
