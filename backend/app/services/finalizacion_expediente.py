from dataclasses import asdict
from datetime import datetime
from typing import Callable

from app.repositories.finalizacion_expediente_persistence import (
    FinalizacionExpedienteError,
    FinalizacionExpedientePersistence,
)
from app.schemas.expediente import ExpedienteRead
from app.schemas.finalizacion_expediente import (
    CierreExpedienteCreate,
    DesistimientoExpedienteCreate,
    HabilitacionCierreRead,
    HabilitacionDesistimientoRead,
    ReaperturaExpedienteCreate,
)
from app.core.actor_context import obtener_actor_actual
from app.domain.roles import RolUsuario


def _usuario_responsable() -> str:
    actor = obtener_actor_actual()
    return getattr(actor, "nombre", None) or "sistema"


class FechaFinalizacionFuturaError(ValueError):
    pass


class FinalizacionExpedienteService:
    def __init__(
        self,
        persistence: FinalizacionExpedientePersistence,
        now: Callable[[], datetime] = datetime.now,
    ) -> None:
        self._persistence = persistence
        self._now = now

    def habilitacion_cierre(self, expediente_id: str) -> HabilitacionCierreRead:
        return self._persistence.habilitacion_cierre(expediente_id)

    def habilitacion_desistimiento(
        self, expediente_id: str
    ) -> HabilitacionDesistimientoRead:
        return self._persistence.habilitacion_desistimiento(expediente_id)

    def cerrar(self, expediente_id: str, data: CierreExpedienteCreate) -> ExpedienteRead:
        ahora = self._now()
        if data.fecha_cierre > ahora.date():
            raise FechaFinalizacionFuturaError("La fecha de cierre no puede ser futura.")
        resultado = self._persistence.cerrar(
            expediente_id, data.fecha_cierre, _usuario_responsable(), ahora
        )
        return ExpedienteRead(**asdict(resultado))

    def desistir(
        self, expediente_id: str, data: DesistimientoExpedienteCreate
    ) -> ExpedienteRead:
        ahora = self._now()
        if data.fecha_desistimiento > ahora.date():
            raise FechaFinalizacionFuturaError(
                "La fecha de desistimiento no puede ser futura."
            )
        resultado = self._persistence.desistir(
            expediente_id,
            data.fecha_desistimiento,
            data.motivo_desistimiento,
            _usuario_responsable(),
            ahora,
        )
        return ExpedienteRead(**asdict(resultado))

    def reabrir(
        self,
        expediente_id: str,
        data: ReaperturaExpedienteCreate,
    ) -> ExpedienteRead:
        actor = obtener_actor_actual()
        if actor is None or getattr(actor, "rol", None) not in (
            RolUsuario.ADMINISTRADOR,
            RolUsuario.SECRETARIO_TECNICO,
        ):
            raise FinalizacionExpedienteError(
                "La reapertura requiere un Administrador o Secretario Técnico autenticado."
            )
        usuario_id = getattr(actor, "id", None)
        usuario = getattr(actor, "nombre", None)
        if not usuario_id or not usuario:
            raise FinalizacionExpedienteError(
                "No se pudo identificar al usuario autenticado responsable."
            )
        resultado = self._persistence.reabrir(
            expediente_id,
            data.motivo,
            usuario_id,
            usuario,
            self._now(),
        )
        return ExpedienteRead(**asdict(resultado))
