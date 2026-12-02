from dataclasses import asdict
from datetime import date
from typing import Callable

from app.repositories.registrar_archivo_persistence import (
    RegistrarArchivoPersistence,
)
from app.schemas.expediente import ExpedienteRead
from app.core.actor_context import obtener_actor_actual

USUARIO_REGISTRO_ARCHIVO = "sistema"  # compatibilidad de importación; API autenticada usa el actor de la petición.
USUARIO_REGISTRO_ARCHIVO_F6D3 = "sistema"


def _usuario_responsable() -> str:
    actor = obtener_actor_actual()
    return getattr(actor, "nombre", None) or USUARIO_REGISTRO_ARCHIVO


class FechaArchivoFuturaError(ValueError):
    def __init__(self, expediente_id: str) -> None:
        super().__init__(
            f"La fecha de archivo del expediente {expediente_id} no puede "
            "ser futura."
        )


class RegistroArchivoService:
    def __init__(
        self,
        persistence: RegistrarArchivoPersistence,
        today: Callable[[], date] = date.today,
    ) -> None:
        self._persistence = persistence
        self._today = today

    def registrar(
        self,
        expediente_id: str,
        fecha_archivo: date,
    ) -> ExpedienteRead:
        if fecha_archivo > self._today():
            raise FechaArchivoFuturaError(expediente_id)
        actualizado = self._persistence.registrar(
            expediente_id,
            fecha_archivo,
            _usuario_responsable(),
        )
        return ExpedienteRead(**asdict(actualizado))

    def registrar_finalizado(
        self,
        expediente_id: str,
        fecha_archivo: date,
    ) -> ExpedienteRead:
        if fecha_archivo > self._today():
            raise FechaArchivoFuturaError(expediente_id)
        actualizado = self._persistence.registrar_finalizado(
            expediente_id,
            fecha_archivo,
            _usuario_responsable(),
        )
        return ExpedienteRead(**asdict(actualizado))
