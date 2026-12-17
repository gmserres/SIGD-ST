from dataclasses import asdict
from uuid import uuid4

from app.domain.solicitud_intervencion import (
    NumeroSolicitudDuplicadoError,
    SolicitudIntervencion,
)
from app.repositories.solicitud_intervencion_repository import (
    SolicitudIntervencionRepository,
)
from app.schemas.solicitud_intervencion import (
    SolicitudIntervencionCreate,
    SolicitudIntervencionRead,
    SolicitudIntervencionUpdate,
)


class SolicitudIntervencionService:
    def __init__(self, repository: SolicitudIntervencionRepository) -> None:
        self._repository = repository

    def crear(
        self,
        data: SolicitudIntervencionCreate,
        *, respaldo: tuple[str, bytes] | None = None, usuario: str | None = None,
    ) -> SolicitudIntervencionRead:
        solicitud_existente = self._repository.obtener_por_numero(
            data.numero_solicitud
        )
        if solicitud_existente is not None:
            raise NumeroSolicitudDuplicadoError(
                "El número de solicitud ya existe."
            )

        solicitud_id = str(uuid4())
        solicitud = SolicitudIntervencion(
            id_solicitud=solicitud_id,
            numero_solicitud=data.numero_solicitud,
            procedencia=data.procedencia,
            id_suna=data.id_suna,
            fecha_ingreso=data.fecha_ingreso,
            establecimiento=data.establecimiento,
            solicitante=data.solicitante,
            motivo=data.motivo,
            prioridad=data.prioridad,
            estado="REGISTRADA",
            establecimiento_id=data.establecimiento_id,
            respaldo_nombre=respaldo[0] if respaldo else None,
            usuario_ingreso=usuario,
        )
        if respaldo:
            self._repository.guardar(solicitud, png=respaldo[1])
        else:
            self._repository.guardar(solicitud)
        return SolicitudIntervencionRead(**asdict(solicitud))

    def obtener_respaldo(self, solicitud_id: str) -> tuple[str, bytes] | None:
        return self._repository.obtener_respaldo(solicitud_id)

    def obtener_por_id(
        self,
        solicitud_id: str,
    ) -> SolicitudIntervencionRead:
        solicitud = self._repository.obtener_por_id(solicitud_id)
        if solicitud is None:
            raise KeyError(solicitud_id)
        return SolicitudIntervencionRead(**asdict(solicitud))

    def actualizar(
        self,
        solicitud_id: str,
        data: SolicitudIntervencionUpdate,
    ) -> SolicitudIntervencionRead:
        solicitud_existente = self._repository.obtener_por_id(
            solicitud_id
        )
        if solicitud_existente is None:
            raise KeyError(solicitud_id)
        if data.procedencia.strip().upper() == "SUNA" and (
            solicitud_existente.procedencia.strip().upper() != "SUNA"
            or data.id_suna != solicitud_existente.id_suna
        ):
            raise ValueError("El ID SUNA se establece al registrar el PNG original.")

        solicitud_con_mismo_numero = (
            self._repository.obtener_por_numero(data.numero_solicitud)
        )
        if (
            solicitud_con_mismo_numero is not None
            and solicitud_con_mismo_numero.id_solicitud != solicitud_id
        ):
            raise NumeroSolicitudDuplicadoError(
                "El número de solicitud ya existe."
            )

        if data.establecimiento_id and data.establecimiento_id != solicitud_existente.establecimiento_id:
            raise ValueError("La referencia institucional de una solicitud registrada no se puede reemplazar.")

        solicitud_actualizada = SolicitudIntervencion(
            id_solicitud=solicitud_id,
            numero_solicitud=data.numero_solicitud,
            procedencia=data.procedencia,
            id_suna=data.id_suna,
            fecha_ingreso=data.fecha_ingreso,
            establecimiento=(solicitud_existente.establecimiento
                             if solicitud_existente.establecimiento_id else data.establecimiento),
            solicitante=data.solicitante,
            motivo=data.motivo,
            prioridad=data.prioridad,
            estado=solicitud_existente.estado,
            establecimiento_id=solicitud_existente.establecimiento_id,
            respaldo_nombre=solicitud_existente.respaldo_nombre,
            usuario_ingreso=solicitud_existente.usuario_ingreso,
        )
        self._repository.guardar(solicitud_actualizada)
        return SolicitudIntervencionRead(
            **asdict(solicitud_actualizada)
        )

    def listar(
        self,
        *,
        numero_solicitud: str | None = None,
        id_suna: str | None = None,
        procedencia: str | None = None,
        establecimiento: str | None = None,
        estado: str | None = None,
    ) -> list[SolicitudIntervencionRead]:
        return [
            SolicitudIntervencionRead(**asdict(solicitud))
            for solicitud in self._repository.listar(
                numero_solicitud=numero_solicitud,
                id_suna=id_suna,
                procedencia=procedencia,
                establecimiento=establecimiento,
                estado=estado,
            )
        ]
