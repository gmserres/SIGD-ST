from threading import Lock

from app.domain.solicitud_intervencion import (
    NumeroSolicitudDuplicadoError,
    SolicitudIntervencion,
)


class InMemorySolicitudIntervencionRepository:
    def __init__(self) -> None:
        self._solicitudes: dict[str, SolicitudIntervencion] = {}

        self._respaldos: dict[str, tuple[str, bytes]] = {}
        self._lock = Lock()

    def obtener_respaldo(self, solicitud_id: str) -> tuple[str, bytes] | None:
        return self._respaldos.get(solicitud_id)

    def guardar(self, solicitud: SolicitudIntervencion, *, png: bytes | None = None) -> None:
        with self._lock:
            self._guardar(solicitud)
            if png is not None and solicitud.respaldo_nombre:
                self._respaldos[solicitud.id_solicitud] = (solicitud.respaldo_nombre, png)

    def _guardar(self, solicitud: SolicitudIntervencion) -> None:
        actual = self._solicitudes.get(solicitud.id_solicitud)
        if actual and actual.respaldo_nombre and (
            actual.id_suna != solicitud.id_suna or actual.procedencia != solicitud.procedencia
        ):
            raise ValueError("La procedencia y el ID de una captura SUNA son inmutables.")
        if solicitud.procedencia.strip().upper() == "SUNA" and solicitud.id_suna:
            for otra in self.listar(id_suna=solicitud.id_suna.strip(), procedencia="SUNA"):
                if otra.id_solicitud != solicitud.id_solicitud:
                    raise NumeroSolicitudDuplicadoError("Ya existe una solicitud con ese ID SUNA.")
        existente = self.obtener_por_numero(solicitud.numero_solicitud)
        if (
            existente is not None
            and existente.id_solicitud != solicitud.id_solicitud
        ):
            raise NumeroSolicitudDuplicadoError(
                "El número de solicitud ya existe."
            )
        self._solicitudes[solicitud.id_solicitud] = solicitud

    def obtener_por_id(
        self,
        solicitud_id: str,
    ) -> SolicitudIntervencion | None:
        return self._solicitudes.get(solicitud_id)

    def obtener_por_numero(
        self,
        numero_solicitud: str,
    ) -> SolicitudIntervencion | None:
        return next(
            (
                solicitud
                for solicitud in self._solicitudes.values()
                if solicitud.numero_solicitud == numero_solicitud
            ),
            None,
        )

    def listar(
        self,
        *,
        numero_solicitud: str | None = None,
        id_suna: str | None = None,
        procedencia: str | None = None,
        establecimiento: str | None = None,
        estado: str | None = None,
    ) -> list[SolicitudIntervencion]:
        solicitudes = reversed(self._solicitudes.values())

        return [
            solicitud
            for solicitud in solicitudes
            if (
                numero_solicitud is None
                or solicitud.numero_solicitud == numero_solicitud
            )
            and (
                id_suna is None
                or (solicitud.id_suna or "").strip() == id_suna
            )
            and (
                procedencia is None
                or solicitud.procedencia.strip().casefold()
                == procedencia.casefold()
            )
            and (
                establecimiento is None
                or establecimiento.casefold()
                in solicitud.establecimiento.casefold()
            )
            and (
                estado is None
                or solicitud.estado.casefold() == estado.casefold()
            )
        ]
