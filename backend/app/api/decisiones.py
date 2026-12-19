from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status

from app.composition.decision_administrativa import (
    decision_administrativa_service,
)
from app.composition.solicitud_intervencion import solicitud_intervencion_service
from app.schemas.decision_expediente import CrearExpedienteDesdeDecision
from app.schemas.decision_administrativa import (
    DecisionAdministrativaCreate,
    DecisionAdministrativaRead,
)
from app.schemas.expediente import ExpedienteCreate, ExpedienteRead
from app.services.decision_administrativa_service import (
    DecisionAprobatoriaDuplicadaError,
)
from app.composition.expediente import expediente_service
from app.core.security import usuario_actual
from app.schemas.auth import UsuarioRead
from app.domain.roles import RolUsuario


router = APIRouter()


@router.post(
    "",
    response_model=DecisionAdministrativaRead,
    status_code=status.HTTP_201_CREATED,
)
def crear_decision(
    data: DecisionAdministrativaCreate,
    actor: Annotated[UsuarioRead, Depends(usuario_actual)],
) -> DecisionAdministrativaRead:
    data = data.model_copy(update={"usuario_registrante": actor.nombre})
    try:
        return decision_administrativa_service.crear(data)
    except DecisionAprobatoriaDuplicadaError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.post(
    "/{decision_id}/expedientes",
    response_model=ExpedienteRead,
    status_code=status.HTTP_201_CREATED,
)
def crear_expediente_desde_decision(
    decision_id: str,
    data: CrearExpedienteDesdeDecision,
    actor: Annotated[UsuarioRead | None, Depends(usuario_actual)] = None,
) -> ExpedienteRead:
    try:
        decision = decision_administrativa_service.obtener_por_id(decision_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Decisión sobre la Intervención no encontrada",
        ) from exc

    if decision.resultado != "Aprobar intervención":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La decisión no aprueba la intervención.",
        )

    if decision.fondo_interviniente is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La decisión no tiene un Fondo Interviniente determinado.",
        )

    if decision.fondo_interviniente != "FONDO_COMPENSADOR":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "El circuito del Fondo Interviniente seleccionado todavía "
                "no está implementado."
            ),
        )

    if not data.contrataciones:
        raise HTTPException(status_code=422, detail="Debe registrar al menos una contratación para crear un expediente de Fondo Compensador.")
    if actor is None or actor.rol not in (RolUsuario.ADMINISTRADOR, RolUsuario.SECRETARIO_TECNICO):
        raise HTTPException(status_code=403, detail="Sólo Administrador o Secretario Técnico puede registrar contrataciones.")

    try:
        solicitud = solicitud_intervencion_service.obtener_por_id(
            decision.solicitud_intervencion_id,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitud de Intervención no encontrada",
        ) from exc

    expediente = ExpedienteCreate(
        numero_interno=data.numero_interno,
        numero_gdeba=data.numero_gdeba,
        tipo_tramite=data.tipo_tramite,
        ejercicio=data.ejercicio,
        solicitud_intervencion_id=solicitud.id_solicitud,
        decision_administrativa_id=decision.id_decision,
        id_suna=solicitud.id_suna,
        establecimiento=solicitud.establecimiento,
        objeto=solicitud.motivo,
        contrataciones=data.contrataciones,
    )
    try:
        return expediente_service.crear(expediente, actor.id if actor else None)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("", response_model=list[DecisionAdministrativaRead])
def listar_decisiones() -> list[DecisionAdministrativaRead]:
    return decision_administrativa_service.listar()


@router.get("/{decision_id}", response_model=DecisionAdministrativaRead)
def obtener_decision(decision_id: str) -> DecisionAdministrativaRead:
    try:
        return decision_administrativa_service.obtener_por_id(decision_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Decisión sobre la Intervención no encontrada",
        ) from exc
