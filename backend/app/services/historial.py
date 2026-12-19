from datetime import date, datetime, timezone
from uuid import uuid4

from app.core.actor_context import (
    consumir_evento_historial_transaccional,
    obtener_actor_actual,
)
from app.schemas.historial import HistorialRead

class HistorialService:
    def __init__(self) -> None:
        self._historial: dict[str, list[HistorialRead]] = {}
        self._repository = None

    def configurar_persistencia(self, repository) -> None:
        self._repository = repository

    def registrar(
        self,
        expediente_id: str,
        accion: str,
        usuario: str | None = None,
        usuario_id: str | None = None,
        detalle: str | None = None,
        *,
        fecha_administrativa: date | None = None,
        entidad_tipo: str | None = None,
        entidad_id: str | None = None,
        documento_op_id: str | None = None,
        motivo: str | None = None,
    ) -> HistorialRead:
        actor = obtener_actor_actual()
        evento_transaccional = consumir_evento_historial_transaccional(
            expediente_id, accion, entidad_tipo, entidad_id, documento_op_id
        )
        if evento_transaccional is not None:
            return evento_transaccional

        actor_id = getattr(actor, "id", None) or usuario_id
        actor_nombre = getattr(actor, "nombre", None)
        evento = HistorialRead(
            id=str(uuid4()),
            expediente_id=expediente_id,
            accion=accion,
            usuario=actor_nombre or usuario or "sistema",
            usuario_id=actor_id,
            fecha=datetime.now(timezone.utc).replace(tzinfo=None),
            fecha_administrativa=fecha_administrativa,
            entidad_tipo=entidad_tipo,
            entidad_id=entidad_id,
            documento_op_id=documento_op_id,
            motivo=motivo,
            detalle=detalle,
        )
        if self._repository is not None:
            self._repository.guardar(evento)
        self._historial.setdefault(expediente_id, []).append(evento)
        return evento

    def listar_por_expediente(self, expediente_id: str) -> list[HistorialRead]:
        if self._repository is not None:
            return self._repository.listar_por_expediente(expediente_id)
        return self._historial.get(expediente_id, [])

historial_service = HistorialService()
