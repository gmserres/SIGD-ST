from contextvars import ContextVar
from dataclasses import dataclass, field
from typing import Any


@dataclass
class RequestActor:
    actor: Any | None = None
    eventos_historial_transaccionales: list[Any] = field(default_factory=list)


_actor_actual: ContextVar[RequestActor | None] = ContextVar(
    "sigd_st_actor_actual", default=None
)


def iniciar_contexto_actor():
    return _actor_actual.set(RequestActor())


def finalizar_contexto_actor(token) -> None:
    _actor_actual.reset(token)


def establecer_actor(actor: Any) -> None:
    contexto = _actor_actual.get()
    if contexto is not None:
        contexto.actor = actor


def obtener_actor_actual() -> Any | None:
    contexto = _actor_actual.get()
    return contexto.actor if contexto is not None else None


def registrar_evento_historial_transaccional(evento: Any) -> None:
    """Conserva un evento escrito por la transacción para deduplicar la respuesta API."""
    contexto = _actor_actual.get()
    if contexto is not None:
        contexto.eventos_historial_transaccionales.append(evento)


def consumir_evento_historial_transaccional(
    expediente_id: str,
    accion: str,
    entidad_tipo: str | None,
    entidad_id: str | None,
    documento_op_id: str | None,
) -> Any | None:
    contexto = _actor_actual.get()
    if contexto is None:
        return None

    eventos = contexto.eventos_historial_transaccionales
    acciones_equivalentes = {
        "DOCUMENTO_AGREGADO": {"DOCUMENTO_AGREGADO", "DOCUMENTO_CARGADO"},
    }.get(accion, {accion})
    for indice, evento in enumerate(eventos):
        if (
            evento.expediente_id == expediente_id
            and evento.accion in acciones_equivalentes
            and evento.entidad_tipo == entidad_tipo
            and evento.entidad_id == entidad_id
            and evento.documento_op_id == documento_op_id
        ):
            return eventos.pop(indice)

    # Algunas rutas legadas sólo registran acción y expediente. Reutilizar el
    # evento transaccional si la coincidencia en esta petición es inequívoca.
    if entidad_tipo is None and entidad_id is None and documento_op_id is None:
        candidatos = [
            (indice, evento)
            for indice, evento in enumerate(eventos)
            if evento.expediente_id == expediente_id
            and evento.accion in acciones_equivalentes
        ]
        if len(candidatos) == 1:
            indice, evento = candidatos[0]
            return eventos.pop(indice)
    return None
