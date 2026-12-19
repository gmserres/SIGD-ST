import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DisposicionOPCard } from '../../src/components/disposiciones/DisposicionOPCard';
import '../../src/styles.css';

function Verificacion() {
  const [abierto, setAbierto] = useState(true);
  const [archivado, setArchivado] = useState(false);
  const guardia = useRef<((continuar: () => void) => void) | null>(null);
  return <>
    <button onClick={() => setAbierto(true)}>Volver a la disposición</button>
    <button onClick={() => { setArchivado(true); setAbierto(true); }}>Consultar disposición archivada</button>
    <button id="cambiar-expediente" onClick={() => guardia.current?.(() => setAbierto(false))}>Cambiar expediente</button>
    <DisposicionOPCard expedienteId="E5B-FIXTURE" documentoOpId="DOC-000001"
      nombreArchivo="OP ficticia.pdf" revisionProveedor={1}
      estadoOP="VIGENTE" cuitIncompatible={false} responsable soloLectura={archivado}
      consultaValidacion="VIGENTE" onConsultarValidacion={() => {}}
      abierto={abierto} onCerrar={() => setAbierto(false)}
      registrarGuardia={(actual) => { guardia.current = actual; }}
      onBorrador={() => {}} onActoActualizado={() => {}}
      datosOP={{ numero: '123/2026', proveedor: 'Proveedor de prueba', importe: 10000 }}
    />
  </>;
}

createRoot(document.getElementById('root')!).render(<Verificacion />);
