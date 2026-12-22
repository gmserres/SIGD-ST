import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { apiRequest } from '../api/apiError';
import {
  cerrarSesion,
  iniciarSesion,
  obtenerSesion,
  UsuarioSesion,
  clearToken,
} from '../api/auth';


export function AuthGate({ children }: { children: (usuario: UsuarioSesion, salir: () => Promise<void>) => ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');

  useEffect(() => {
    obtenerSesion().then(setUsuario).finally(() => setCargando(false));
    const expirada = () => {
      setError('La sesión venció o dejó de ser válida. Volvé a iniciar sesión.');
      setUsuario(null);
    };
    window.addEventListener('sigd-st-auth-expired', expirada);
    return () => window.removeEventListener('sigd-st-auth-expired', expirada);
  }, []);

  async function ingresar(event: FormEvent) {
    event.preventDefault();
    setEnviando(true);
    setError('');
    try {
      setUsuario(await iniciarSesion(email, password));
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible iniciar sesión.');
    } finally {
      setEnviando(false);
    }
  }

  if (cargando) return <main className="auth-screen"><p>Verificando sesión…</p></main>;
  if (!usuario) {
    return (
      <main className="auth-screen">
        <form className="auth-card" onSubmit={ingresar}>
          <img src="/branding/logo-sigd-st-sidebar.png" alt="SIGD-ST" />
          <div><span>Acceso institucional</span><h1>Iniciar sesión</h1></div>
          {error && <div className="notice error" role="alert">{error}</div>}
          <label>Correo electrónico<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
          <label>Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <button className="primary" disabled={enviando}>{enviando ? 'Ingresando…' : 'Ingresar'}</button>
        </form>
      </main>
    );
  }
  if (usuario.cambio_clave_pendiente) {
    return <main className="auth-screen">
      <form className="auth-card" onSubmit={async (evento) => {
        evento.preventDefault();
        if (nueva !== confirmacion) { setError('Las contraseñas deben coincidir.'); return; }
        setEnviando(true);
        setError('');
        try {
          await apiRequest('/auth/cambiar-clave', { method: 'POST', body: JSON.stringify({ password: nueva }) });
          clearToken();
          setUsuario(null);
          setNueva('');
          setConfirmacion('');
        } catch (causa) {
          setError(causa instanceof Error ? causa.message : 'No se pudo cambiar la contraseña.');
        } finally { setEnviando(false); }
      }}>
        <h1>Cambiar contraseña temporal</h1>
        {error && <div className="notice error" role="alert">{error}</div>}
        <label>Nueva contraseña<input type="password" autoComplete="new-password" required minLength={12} maxLength={1024}
          value={nueva} onChange={(evento) => setNueva(evento.target.value)} /></label>
        <label>Confirmar contraseña<input type="password" autoComplete="new-password" required minLength={12} maxLength={1024}
          value={confirmacion} onChange={(evento) => setConfirmacion(evento.target.value)} /></label>
        <button className="primary" disabled={enviando}>Cambiar contraseña</button>
        <button type="button" className="secondary" disabled={enviando} onClick={() => void cerrarSesion().finally(() => {
          clearToken(); setUsuario(null); setNueva(''); setConfirmacion('');
        })}>Cerrar sesión</button>
      </form>
    </main>;
  }
  return children(usuario, async () => { await cerrarSesion(); setUsuario(null); });
}
