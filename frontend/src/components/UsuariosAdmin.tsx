import { useEffect, useState } from 'react';
import { apiRequest } from '../api/apiError';
import type { UsuarioSesion } from '../api/auth';
import { formatearFechaHoraArgentina } from '../utils/fechas';
import { Modal } from './ui';

const roles = {
  ADMINISTRADOR: 'Administrador',
  SECRETARIO_TECNICO: 'Secretaría Técnica',
  OPERADOR: 'Operador',
  CONSULTA: 'Consulta',
};
type Formulario = { nombre: string; email: string; rol: UsuarioSesion['rol']; password: string };
type Accion = 'alta' | 'edicion' | 'clave' | 'estado';
type Actuacion = {
  id: number; responsable_id: string | null; responsable: string | null; referencia: string | null;
  operacion: string; usuario_id: string; registrada_en: string;
  anterior: Partial<UsuarioSesion> | null; nuevo: Partial<UsuarioSesion> | null;
};
const nombresOperacion: Record<string, string> = {
  ALTA: 'Alta', MODIFICACION: 'Modificación de datos', CAMBIO_ROL: 'Cambio de rol',
  HABILITACION: 'Habilitación', DESHABILITACION: 'Deshabilitación',
  RESTABLECIMIENTO: 'Restablecimiento de contraseña', RECUPERACION_TECNICA: 'Recuperación técnica',
};
const rutas = '/auth/usuarios';

export function UsuariosAdmin({ usuarioActual }: { usuarioActual: string }) {
  const [usuarios, setUsuarios] = useState<UsuarioSesion[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [operacion, setOperacion] = useState<{ accion: Accion; usuario?: UsuarioSesion }>();
  const [form, setForm] = useState<Formulario>({ nombre: '', email: '', rol: 'CONSULTA', password: '' });
  const [historial, setHistorial] = useState<Actuacion[]>();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [errorModal, setErrorModal] = useState('');
  const ultimoAdmin = usuarios.filter((u) => u.activo && u.rol === 'ADMINISTRADOR').length === 1;

  async function cargar() { setUsuarios(await apiRequest<UsuarioSesion[]>(rutas)); }
  useEffect(() => { void cargar().catch((causa: Error) => setError(causa.message)); }, []);

  function abrir(accion: Accion, usuario?: UsuarioSesion) {
    setErrorModal('');
    setOperacion({ accion, usuario });
    setForm({ nombre: usuario?.nombre ?? '', email: usuario?.email ?? '', rol: usuario?.rol ?? 'CONSULTA', password: '' });
  }

  function cerrar() { setOperacion(undefined); setForm({ ...form, password: '' }); }

  async function guardar() {
    if (!operacion) return;
    const { accion, usuario } = operacion;
    const base = usuario ? rutas + '/' + encodeURIComponent(usuario.id) : rutas;
    const datos = { nombre: form.nombre, email: form.email, rol: form.rol };
    const ruta = accion === 'estado' ? base + '/estado' : accion === 'clave' ? base + '/restablecer-clave' : base;
    const method = accion === 'estado' ? 'PATCH' : accion === 'edicion' ? 'PUT' : 'POST';
    const cuerpo = accion === 'estado' ? { activo: !usuario?.activo } : accion === 'clave' ? { password: form.password } :
      accion === 'alta' ? { ...datos, password: form.password } : datos;
    setOcupado(true); setErrorModal(''); setError(''); setAviso('');
    try {
      await apiRequest(ruta, { method, body: JSON.stringify(cuerpo) });
      cerrar();
      setHistorial(undefined);
      setAviso('Operación registrada.');
      await cargar().catch((causa: Error) => setError(causa.message));
    } catch (causa) {
      setErrorModal(causa instanceof Error ? causa.message : 'No se pudo completar la operación.');
    } finally { setOcupado(false); }
  }

  const seleccionado = operacion?.usuario;
  const protegido = seleccionado?.activo && seleccionado.rol === 'ADMINISTRADOR' && ultimoAdmin;
  const visibles = usuarios.filter((u) => `${u.nombre} ${u.email}`.toLocaleLowerCase().includes(busqueda.trim().toLocaleLowerCase()));
  const titulos = { alta: 'Nuevo usuario', edicion: 'Modificar usuario', clave: 'Restablecer contraseña',
    estado: seleccionado?.activo ? 'Deshabilitar usuario' : 'Habilitar usuario' };

  return <section className="card">
    <div className="card-title admin-catalogo-cabecera"><h4>Usuarios</h4>
      <div className="admin-acciones">
        <button type="button" className="secondary" onClick={() => void apiRequest<Actuacion[]>(rutas + '/historial')
          .then(setHistorial).catch((causa: Error) => setError(causa.message))}>Consultar historial de usuarios</button>
        <button type="button" className="primary" onClick={() => abrir('alta')}>+ Nuevo usuario</button>
      </div>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {aviso && <p className="notice ok" role="status">{aviso}</p>}
    <label className="proveedores-search">Buscar usuario<input type="search" value={busqueda}
      onChange={(evento) => setBusqueda(evento.target.value)} /></label>
    <div className="proveedores-table-wrap"><table>
      <thead><tr><th>Apellido y nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr></thead>
      <tbody>{visibles.map((usuario) => {
        const noDeshabilitar = usuario.activo && (usuario.id === usuarioActual || (usuario.rol === 'ADMINISTRADOR' && ultimoAdmin));
        return <tr key={usuario.id}>
          <td>{usuario.nombre}</td><td>{usuario.email}</td><td>{roles[usuario.rol]}</td>
          <td><span className={usuario.activo ? 'badge green' : 'badge yellow'}>{usuario.activo ? 'Habilitado' : 'Deshabilitado'}</span></td>
          <td><div className="admin-acciones">
            <button type="button" className="small-button" onClick={() => abrir('edicion', usuario)}>Modificar</button>
            <button type="button" className="small-button" onClick={() => abrir('clave', usuario)}>Restablecer contraseña</button>
            <button type="button" className="small-button" disabled={noDeshabilitar}
              onClick={() => abrir('estado', usuario)}>{usuario.activo ? 'Deshabilitar' : 'Habilitar'}</button>
          </div>{noDeshabilitar && <small>{usuario.id === usuarioActual ?
            'Es tu cuenta activa.' : 'Debe permanecer un administrador habilitado.'}</small>}</td>
        </tr>;
      })}{!visibles.length && <tr><td colSpan={5}>Sin usuarios para esta búsqueda.</td></tr>}</tbody>
    </table></div>
    {historial && <section className="admin-historial admin-usuarios-historial"><h4>Historial de usuarios</h4>
      {!historial.length && <p>Sin actuaciones registradas.</p>}
      {historial.map((fila) => <details key={fila.id}>
        <summary>{nombresOperacion[fila.operacion] ?? fila.operacion} · {fila.nuevo?.nombre ?? fila.usuario_id}
          {' · '}{formatearFechaHoraArgentina(fila.registrada_en, true, { segundos: true })}</summary>
        <div className="admin-usuarios-historial-detalle">
        <p>Responsable {fila.responsable ?? fila.responsable_id ?? 'Consola técnica'}</p>
        {fila.referencia && <p>{fila.referencia}</p>}
        {[['Anterior', fila.anterior], ['Registrado', fila.nuevo]] .map(([etiqueta, valor], indice) => {
          if (!valor || typeof valor === 'string') return null;
          return <p key={indice}><strong>{String(etiqueta)}</strong> · {valor.nombre} · {valor.email} · {valor.rol && roles[valor.rol]}
            {' · '}{valor.activo ? 'Habilitado' : 'Deshabilitado'}</p>;
        })}
        </div>
      </details>)}
    </section>}
    {operacion && <Modal title={titulos[operacion.accion]} open onRequestClose={() => { if (!ocupado) cerrar(); }}>
      <form className="admin-usuarios-formulario" onSubmit={(evento) => { evento.preventDefault(); void guardar(); }}>
        {errorModal && <p className="notice error" role="alert">{errorModal}</p>}
        {seleccionado && <p>{seleccionado.nombre} · {seleccionado.email}</p>}
        {(operacion.accion === 'alta' || operacion.accion === 'edicion') && <>
          <label>Apellido y nombre<input required minLength={2} maxLength={255} value={form.nombre}
            onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label>
          <label>Correo electrónico<input type="email" autoComplete="off" required maxLength={320} value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Rol<select value={form.rol} disabled={protegido}
            onChange={(e) => setForm({ ...form, rol: e.target.value as UsuarioSesion['rol'] })}>
            {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {protegido && <p>El último administrador habilitado debe conservar su rol.</p>}
        </>}
        {(operacion.accion === 'alta' || operacion.accion === 'clave') && <label>Contraseña temporal
          <input type="password" autoComplete="new-password" required minLength={12} maxLength={1024} value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>}
        {operacion.accion === 'clave' && <p>Se cerrarán las sesiones anteriores y se exigirá una contraseña nueva al ingresar.</p>}
        {operacion.accion === 'estado' && <p>{seleccionado?.activo
          ? 'Se cerrarán sus sesiones y se bloquearán nuevos ingresos.'
          : 'Podrá volver a ingresar con una nueva sesión.'}</p>}
        <div className="admin-acciones">
          <button type="button" className="secondary" disabled={ocupado} onClick={cerrar}>Cancelar</button>
          <button className="primary" disabled={ocupado}>{operacion.accion === 'estado' ? 'Confirmar' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>}
  </section>;
}
