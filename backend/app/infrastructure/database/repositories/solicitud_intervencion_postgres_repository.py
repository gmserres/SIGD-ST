from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.infrastructure.database.establecimientos import establecimientos_activos

from app.domain.solicitud_intervencion import (
    NumeroSolicitudDuplicadoError,
    SolicitudIntervencion,
)
from app.infrastructure.database.mappers.solicitud_intervencion_mapper import (
    a_dominio,
    a_modelo,
    actualizar_modelo,
)
from app.infrastructure.database.models.solicitud_intervencion_model import (
    SolicitudIntervencionModel,
)


class PostgresSolicitudIntervencionRepository:
    def __init__(
        self,
        session_factory: sessionmaker[Session],
    ) -> None:
        self._session_factory = session_factory

    def obtener_respaldo(self, solicitud_id: str) -> tuple[str, bytes] | None:
        with self._session_factory() as session:
            modelo = session.get(SolicitudIntervencionModel, solicitud_id)
            if modelo and modelo.respaldo_nombre and modelo.respaldo_png is not None:
                return modelo.respaldo_nombre, modelo.respaldo_png
            return None

    def guardar(self, solicitud: SolicitudIntervencion, *, png: bytes | None = None) -> None:
        with self._session_factory() as session:
            try:
                modelo = session.get(
                    SolicitudIntervencionModel,
                    solicitud.id_solicitud,
                )
                if modelo is None:
                    if solicitud.establecimiento_id or png is not None:
                        (fila,) = establecimientos_activos(
                            session, [solicitud.establecimiento_id] if solicitud.establecimiento_id else [],
                            abreviatura=solicitud.establecimiento,
                        )
                        solicitud.establecimiento_id = fila.id
                        solicitud.establecimiento = fila.nombre_abreviado
                    modelo = a_modelo(solicitud)
                    modelo.respaldo_png = png
                    modelo.respaldo_nombre = solicitud.respaldo_nombre
                    modelo.usuario_ingreso = solicitud.usuario_ingreso
                    session.add(modelo)
                else:
                    solicitud.establecimiento_id = modelo.establecimiento_id
                    if modelo.establecimiento_id:
                        solicitud.establecimiento = modelo.establecimiento
                    if modelo.respaldo_nombre and (
                        modelo.procedencia != solicitud.procedencia or modelo.id_suna != solicitud.id_suna
                    ):
                        raise ValueError("La procedencia y el ID de una captura SUNA son inmutables.")
                    actualizar_modelo(modelo, solicitud)
                session.commit()
            except IntegrityError as exc:
                session.rollback()
                diagnostico = getattr(exc.orig, "diag", None)
                constraint_name = getattr(
                    diagnostico,
                    "constraint_name",
                    None,
                )
                if constraint_name == "uq_solicitud_id_suna":
                    raise NumeroSolicitudDuplicadoError("Ya existe una solicitud con ese ID SUNA.") from exc
                if constraint_name == (
                    "uq_solicitudes_intervencion_numero_solicitud"
                ):
                    raise NumeroSolicitudDuplicadoError(
                        "El número de solicitud ya existe."
                    ) from exc
                raise
            except Exception:
                session.rollback()
                raise

    def obtener_por_id(
        self,
        solicitud_id: str,
    ) -> SolicitudIntervencion | None:
        with self._session_factory() as session:
            modelo = session.get(
                SolicitudIntervencionModel,
                solicitud_id,
            )
            if modelo is None:
                return None
            return a_dominio(modelo)

    def obtener_por_numero(
        self,
        numero_solicitud: str,
    ) -> SolicitudIntervencion | None:
        with self._session_factory() as session:
            consulta = select(SolicitudIntervencionModel).where(
                SolicitudIntervencionModel.numero_solicitud
                == numero_solicitud
            )
            modelo = session.scalar(consulta)
            if modelo is None:
                return None
            return a_dominio(modelo)

    def listar(
        self,
        *,
        numero_solicitud: str | None = None,
        id_suna: str | None = None,
        procedencia: str | None = None,
        establecimiento: str | None = None,
        estado: str | None = None,
    ) -> list[SolicitudIntervencion]:
        with self._session_factory() as session:
            consulta = select(SolicitudIntervencionModel)

            if numero_solicitud is not None:
                consulta = consulta.where(
                    SolicitudIntervencionModel.numero_solicitud
                    == numero_solicitud
                )
            if id_suna is not None:
                consulta = consulta.where(
                    func.trim(SolicitudIntervencionModel.id_suna) == id_suna
                )
            if procedencia is not None:
                consulta = consulta.where(
                    func.lower(func.trim(SolicitudIntervencionModel.procedencia))
                    == procedencia.lower()
                )
            if establecimiento is not None:
                consulta = consulta.where(
                    SolicitudIntervencionModel.establecimiento.icontains(
                        establecimiento,
                        autoescape=True,
                    )
                )
            if estado is not None:
                consulta = consulta.where(
                    func.lower(SolicitudIntervencionModel.estado)
                    == estado.lower()
                )

            modelos = session.scalars(consulta.order_by(
                SolicitudIntervencionModel.creado.desc().nulls_last(),
                SolicitudIntervencionModel.id_solicitud.desc(),
            )).all()
            return [a_dominio(modelo) for modelo in modelos]
