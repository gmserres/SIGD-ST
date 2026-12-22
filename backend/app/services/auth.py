from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import select, update, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker, Session

from app.core.passwords import hash_password, hash_session_token, new_session_token, verify_password
from app.domain.roles import RolUsuario
from app.infrastructure.database.models.usuario_model import HistorialUsuarioModel, SesionUsuarioModel, UsuarioModel
from app.schemas.auth import UsuarioCreate, UsuarioRead


SESSION_HOURS = 8


def _utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class CredencialesInvalidasError(Exception):
    pass


class EmailDuplicadoError(Exception):
    pass


class GestionUsuarioError(ValueError):
    pass


class AuthService:
    def __init__(self, session_factory: sessionmaker[Session]):
        self._session_factory = session_factory

    @staticmethod
    def _read(model: UsuarioModel) -> UsuarioRead:
        return UsuarioRead(
            id=model.id,
            nombre=model.nombre,
            email=model.email,
            rol=RolUsuario(model.rol),
            activo=model.activo,
            creado_en=model.creado_en,
            cambio_clave_pendiente=model.cambio_clave_pendiente,
        )

    def crear_usuario(self, data: UsuarioCreate, actor=None, *, temporal=False) -> UsuarioRead:
        now = _utcnow()
        model = UsuarioModel(
            id=str(uuid4()), nombre=data.nombre, email=data.email, rol=data.rol.value,
            password_hash=hash_password(data.password), activo=True,
            creado_en=now, actualizado_en=now, cambio_clave_pendiente=temporal or actor is not None,
        )
        with self._session_factory() as session:
            self._bloquear_gestion(session, actor)
            session.add(model)
            try:
                session.flush()
                if actor is not None or temporal:
                    self._auditar(session, model, "ALTA", actor, referencia="Inicialización técnica" if temporal else None)
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                raise EmailDuplicadoError("Ya existe un usuario con ese correo electrónico.") from exc
            return self._read(model)

    def listar_usuarios(self) -> list[UsuarioRead]:
        with self._session_factory() as session:
            models = session.scalars(select(UsuarioModel).order_by(UsuarioModel.nombre)).all()
            return [self._read(model) for model in models]

    def autenticar(self, email: str, password: str) -> tuple[str, int, UsuarioRead]:
        with self._session_factory() as session:
            user = session.scalar(select(UsuarioModel).where(UsuarioModel.email == email).with_for_update())
            if user is None or not user.activo or not verify_password(password, user.password_hash):
                raise CredencialesInvalidasError("Credenciales inválidas.")
            raw_token = new_session_token()
            now = _utcnow()
            session.add(SesionUsuarioModel(
                token_hash=hash_session_token(raw_token), usuario_id=user.id,
                creada_en=now, expira_en=now + timedelta(hours=SESSION_HOURS), revocada_en=None,
            ))
            session.commit()
            return raw_token, SESSION_HOURS * 3600, self._read(user)

    def usuario_por_token(self, token: str) -> UsuarioRead | None:
        now = _utcnow()
        with self._session_factory() as session:
            row = session.execute(
                select(SesionUsuarioModel, UsuarioModel)
                .join(UsuarioModel, UsuarioModel.id == SesionUsuarioModel.usuario_id)
                .where(
                    SesionUsuarioModel.token_hash == hash_session_token(token),
                    SesionUsuarioModel.revocada_en.is_(None),
                    SesionUsuarioModel.expira_en > now,
                    UsuarioModel.activo.is_(True),
                )
            ).first()
            return self._read(row[1]) if row else None

    def cerrar_sesion(self, token: str) -> None:
        with self._session_factory() as session:
            session.execute(
                update(SesionUsuarioModel)
                .where(SesionUsuarioModel.token_hash == hash_session_token(token))
                .values(revocada_en=_utcnow())
            )
            session.commit()

    @staticmethod
    def _bloquear_gestion(session, actor):
        if session.get_bind().dialect.name == "postgresql":
            session.execute(text("SELECT pg_advisory_xact_lock(620260038)"))
        if actor is not None:
            responsable = session.get(UsuarioModel, actor.id, with_for_update=True)
            if not responsable or not responsable.activo or responsable.rol != RolUsuario.ADMINISTRADOR or responsable.cambio_clave_pendiente:
                raise GestionUsuarioError("La cuenta responsable ya no puede administrar usuarios.")

    @staticmethod
    def _obtener_usuario(session, usuario_id):
        user = session.get(UsuarioModel, usuario_id, with_for_update=True)
        if user is None:
            raise KeyError(usuario_id)
        return user

    @staticmethod
    def _snapshot(user):
        return dict(nombre=user.nombre, email=user.email, rol=user.rol, activo=user.activo)

    @classmethod
    def _auditar(cls, session, user, operacion, actor, anterior=None, referencia=None):
        session.add(HistorialUsuarioModel(
            usuario_id=user.id, responsable_id=actor.id if actor else None, operacion=operacion,
            registrada_en=_utcnow(), anterior=anterior, nuevo=cls._snapshot(user), referencia=referencia,
        ))

    @staticmethod
    def _revocar(session, usuario_id):
        session.execute(update(SesionUsuarioModel)
            .where(SesionUsuarioModel.usuario_id == usuario_id, SesionUsuarioModel.revocada_en.is_(None))
            .values(revocada_en=_utcnow()))

    @staticmethod
    def _proteger_administrador(session, user, activo, rol):
        if user.activo and user.rol == RolUsuario.ADMINISTRADOR and (not activo or rol != RolUsuario.ADMINISTRADOR):
            otro = session.scalar(select(UsuarioModel.id).where(
                UsuarioModel.id != user.id, UsuarioModel.activo.is_(True), UsuarioModel.rol == RolUsuario.ADMINISTRADOR,
            ).limit(1))
            if otro is None:
                raise GestionUsuarioError("Debe permanecer al menos un administrador habilitado.")

    def actualizar_estado(self, usuario_id: str, activo: bool, actor=None) -> UsuarioRead:
        with self._session_factory.begin() as session:
            self._bloquear_gestion(session, actor)
            user = self._obtener_usuario(session, usuario_id)
            self._proteger_administrador(session, user, activo, user.rol)
            if user.activo == activo:
                return self._read(user)
            anterior = self._snapshot(user)
            user.activo = activo
            user.actualizado_en = _utcnow()
            if not activo:
                self._revocar(session, user.id)
            self._auditar(session, user, "HABILITACION" if activo else "DESHABILITACION", actor, anterior)
            return self._read(user)

    def modificar_usuario(self, usuario_id, data, actor):
        try:
            with self._session_factory.begin() as session:
                self._bloquear_gestion(session, actor)
                user = self._obtener_usuario(session, usuario_id)
                self._proteger_administrador(session, user, user.activo, data.rol)
                anterior = self._snapshot(user)
                if (user.nombre, user.email) != (data.nombre, data.email):
                    user.nombre, user.email = data.nombre, data.email
                    self._auditar(session, user, "MODIFICACION", actor, anterior)
                if user.rol != data.rol:
                    anterior_rol = self._snapshot(user)
                    user.rol = data.rol.value
                    self._revocar(session, user.id)
                    self._auditar(session, user, "CAMBIO_ROL", actor, anterior_rol)
                if anterior != self._snapshot(user):
                    user.actualizado_en = _utcnow()
                return self._read(user)
        except IntegrityError as exc:
            raise EmailDuplicadoError("Ya existe un usuario con ese correo electrónico.") from exc

    def restablecer_clave(self, usuario_id, password, actor=None, referencia=None):
        nuevo_hash = hash_password(password)
        with self._session_factory.begin() as session:
            self._bloquear_gestion(session, actor)
            user = self._obtener_usuario(session, usuario_id)
            anterior = self._snapshot(user)
            if actor is None:
                if user.rol != RolUsuario.ADMINISTRADOR or not referencia:
                    raise GestionUsuarioError("La recuperación técnica requiere un administrador existente y una referencia.")
                user.activo = True
            if verify_password(password, user.password_hash):
                raise GestionUsuarioError("La contraseña temporal debe ser distinta de la actual.")
            user.password_hash = nuevo_hash
            user.cambio_clave_pendiente = True
            user.actualizado_en = _utcnow()
            self._revocar(session, user.id)
            self._auditar(session, user, "RESTABLECIMIENTO" if actor else "RECUPERACION_TECNICA", actor, anterior, referencia)
            return self._read(user)

    def cambiar_clave_pendiente(self, token, password):
        with self._session_factory.begin() as session:
            ahora = _utcnow()
            clave_token = hash_session_token(token)
            sesion = session.get(SesionUsuarioModel, clave_token)
            if sesion is None:
                raise CredencialesInvalidasError()
            user = self._obtener_usuario(session, sesion.usuario_id)
            session.refresh(sesion)
            if not user.activo or sesion.revocada_en is not None or sesion.expira_en <= ahora:
                raise CredencialesInvalidasError()
            if not user.cambio_clave_pendiente or verify_password(password, user.password_hash):
                raise GestionUsuarioError("Ingresá una contraseña nueva, distinta de la temporal.")
            user.password_hash = hash_password(password)
            user.cambio_clave_pendiente = False
            user.actualizado_en = ahora
            self._revocar(session, user.id)

    def historial_usuarios(self):
        with self._session_factory() as session:
            return [dict(id=fila.id, responsable_id=fila.responsable_id, responsable=nombre,
                         usuario_id=fila.usuario_id, operacion=fila.operacion, registrada_en=fila.registrada_en,
                         anterior=fila.anterior, nuevo=fila.nuevo, referencia=fila.referencia)
                    for fila, nombre in session.execute(select(HistorialUsuarioModel, UsuarioModel.nombre)
                        .outerjoin(UsuarioModel, UsuarioModel.id == HistorialUsuarioModel.responsable_id)
                        .order_by(HistorialUsuarioModel.id.desc()))]
