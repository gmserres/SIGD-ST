from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import insert as insert_postgres
from sqlalchemy.dialects.sqlite import insert as insert_sqlite
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.domain.proveedor import (
    CuitProveedorDuplicadoError,
    Proveedor,
    normalizar_cuit,
    validar_cuit,
)
from app.infrastructure.database.mappers.proveedor_mapper import (
    a_dominio,
    a_modelo,
)
from app.infrastructure.database.models.proveedor_model import (
    ProveedorActuacionModel,
    ProveedorModel,
)


from app.schemas.auth import UsuarioRead
from app.schemas.proveedor import ProveedorActuacionRead


class PostgresProveedorRepository:
    def __init__(
        self,
        session_factory: sessionmaker[Session],
    ) -> None:
        self._session_factory = session_factory

    @staticmethod
    def _actuacion(session, proveedor_id, actor, accion, anterior, nuevo, motivo=None):
        session.add(ProveedorActuacionModel(
            proveedor_id=proveedor_id, accion=accion, registrada_en=datetime.now(UTC),
            usuario_id=actor.id, usuario_nombre=actor.nombre,
            valor_anterior=anterior, valor_nuevo=nuevo, motivo=motivo,
        ))

    def registrar(self, proveedor: Proveedor, actor: UsuarioRead) -> None:
        validar_cuit(proveedor.cuit)
        try:
            with self._session_factory.begin() as session:
                session.add(a_modelo(proveedor))
                session.flush()
                self._actuacion(session, proveedor.id_proveedor, actor, "ALTA", None, proveedor.razon_social)
        except IntegrityError as exc:
            diagnostico = getattr(exc.orig, "diag", None)
            if getattr(diagnostico, "constraint_name", None) == "uq_proveedores_cuit":
                raise CuitProveedorDuplicadoError("Ya existe un proveedor registrado con ese CUIT.") from exc
            raise

    def modificar_razon_social(self, proveedor_id, razon_social, motivo, actor):
        return self._modificar(proveedor_id, "razon_social", razon_social, motivo, actor)

    def actualizar_estado(self, proveedor_id, activo, motivo, actor):
        return self._modificar(proveedor_id, "activo", activo, motivo, actor)

    def _modificar(self, proveedor_id, campo, nuevo, motivo, actor):
        if not motivo.strip():
            raise ValueError("Informá el motivo de la modificación.")
        with self._session_factory.begin() as session:
            modelo = self._obtener(session, proveedor_id, bloquear=True)
            if modelo is None:
                raise KeyError(proveedor_id)
            anterior = getattr(modelo, campo)
            if anterior != nuevo:
                if campo == "activo" and nuevo:
                    validar_cuit(modelo.cuit)
                setattr(modelo, campo, nuevo)
                accion = "CAMBIO_RAZON_SOCIAL" if campo == "razon_social" else (
                    "REACTIVACION" if nuevo else "DESACTIVACION"
                )
                self._actuacion(session, modelo.id_proveedor, actor, accion, anterior, nuevo, motivo)
            return a_dominio(modelo)

    @staticmethod
    def _obtener(session, proveedor_id, *, bloquear=False):
        try:
            identificador = str(UUID(proveedor_id))
        except ValueError:
            return None
        return session.get(ProveedorModel, identificador, with_for_update=bloquear)

    def obtener_por_id(self, proveedor_id: str) -> Proveedor | None:
        with self._session_factory() as session:
            modelo = self._obtener(session, proveedor_id)
            return a_dominio(modelo) if modelo is not None else None

    def revisar_importacion(
        self, filas: dict[str, str], *, actor: UsuarioRead, lote: str | None,
    ) -> tuple[dict[str, Proveedor], set[str]]:
        if not filas:
            return {}, set()
        consulta = select(ProveedorModel).where(ProveedorModel.cuit.in_(filas))
        if lote is None:
            with self._session_factory() as session:
                return {fila.cuit: a_dominio(fila) for fila in session.scalars(consulta)}, set()
        with self._session_factory.begin() as session:
            insertar = insert_postgres if session.get_bind().dialect.name == "postgresql" else insert_sqlite
            altas = sorted(filas.items())
            incorporados = session.execute(insertar(ProveedorModel).values([
                dict(id_proveedor=str(uuid4()), cuit=cuit, razon_social=razon_social, activo=True)
                for cuit, razon_social in altas
            ]).on_conflict_do_nothing(index_elements=[ProveedorModel.cuit]).returning(
                ProveedorModel.id_proveedor, ProveedorModel.cuit, ProveedorModel.razon_social,
            )).all()
            for identificador, _, nombre in incorporados:
                self._actuacion(
                    session, identificador, actor, "ALTA", None, nombre,
                    f"Importación CSV SICOINCE · lote SHA-256 {lote}",
                )
            return {fila.cuit: a_dominio(fila) for fila in session.scalars(consulta)}, {
                cuit for _, cuit, _ in incorporados
            }

    def historial(self, proveedor_id: str) -> list[ProveedorActuacionRead]:
        with self._session_factory() as session:
            modelo = self._obtener(session, proveedor_id)
            if modelo is None:
                raise KeyError(proveedor_id)
            filas = session.scalars(select(ProveedorActuacionModel).where(
                ProveedorActuacionModel.proveedor_id == modelo.id_proveedor
            ).order_by(ProveedorActuacionModel.id.desc()))
            return [ProveedorActuacionRead.model_validate(fila, from_attributes=True) for fila in filas]

    def obtener_por_cuit(
        self,
        cuit: str,
    ) -> Proveedor | None:
        cuit_normalizado = normalizar_cuit(cuit)
        with self._session_factory() as session:
            modelo = session.scalar(
                select(ProveedorModel).where(
                    ProveedorModel.cuit == cuit_normalizado
                )
            )
            if modelo is None:
                return None
            return a_dominio(modelo)

    def listar(
        self,
        *,
        buscar: str | None = None,
        activo: bool | None = None,
    ) -> list[Proveedor]:
        with self._session_factory() as session:
            consulta = select(ProveedorModel)

            if buscar is not None and buscar.strip():
                termino = buscar.strip()
                try:
                    cuit = normalizar_cuit(termino)
                except (TypeError, ValueError):
                    cuit = None

                condiciones = [
                    ProveedorModel.razon_social.icontains(
                        termino,
                        autoescape=True,
                    )
                ]
                if cuit is not None:
                    condiciones.append(ProveedorModel.cuit == cuit)
                consulta = consulta.where(or_(*condiciones))

            if activo is not None:
                consulta = consulta.where(
                    ProveedorModel.activo.is_(activo)
                )

            consulta = consulta.order_by(
                ProveedorModel.razon_social,
                ProveedorModel.cuit,
                ProveedorModel.id_proveedor,
            )
            modelos = session.scalars(consulta).all()
            return [a_dominio(modelo) for modelo in modelos]
