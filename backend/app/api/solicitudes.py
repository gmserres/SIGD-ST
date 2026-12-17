from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, Response, UploadFile, status

from app.core.actor_context import obtener_actor_actual
from app.services.respaldo_suna import LIMITE_PNG, extraer_id_suna, validar_png
from app.services.timeline_expediente import ZONA_ARGENTINA

from app.composition.solicitud_intervencion import (
    solicitud_intervencion_service,
)
from app.domain.solicitud_intervencion import (
    NumeroSolicitudDuplicadoError,
)
from app.schemas.solicitud_intervencion import (
    SolicitudIntervencionCreate,
    SolicitudIntervencionRead,
    SolicitudIntervencionUpdate,
)
from app.composition.timeline_solicitud import timeline_solicitud_service
from app.schemas.timeline_solicitud import EventoTimelineSolicitudRead
from app.services.timeline_solicitud import SolicitudTimelineInexistenteError


router = APIRouter()


@router.post(
    "",
    response_model=SolicitudIntervencionRead,
    status_code=status.HTTP_201_CREATED,
)
def crear_solicitud(
    data: SolicitudIntervencionCreate,
) -> SolicitudIntervencionRead:
    if data.procedencia.strip().upper() == "SUNA":
        raise HTTPException(422, "Adjuntá el PNG original para registrar una solicitud SUNA.")
    try:
        return solicitud_intervencion_service.crear(data)
    except NumeroSolicitudDuplicadoError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/suna", response_model=SolicitudIntervencionRead, status_code=201)
def crear_solicitud_suna(
    numero_solicitud: str = Form(...),
    establecimiento: str = Form(...),
    solicitante: str = Form(...),
    motivo: str = Form(...),
    prioridad: str = Form(...),
    archivo: UploadFile = File(...),
    establecimiento_id: str | None = Form(None),
) -> SolicitudIntervencionRead:
    actor = obtener_actor_actual()
    if actor is None:
        raise HTTPException(401, "Autenticación requerida.")
    nombre = archivo.filename or ""
    try:
        id_suna = extraer_id_suna(nombre)
        if not all(valor.strip() for valor in (solicitante, motivo, prioridad)):
            raise ValueError("Completá solicitante, motivo y prioridad.")
        png = archivo.file.read(LIMITE_PNG + 1)
        validar_png(png)
        data = SolicitudIntervencionCreate(
            numero_solicitud=numero_solicitud, procedencia="SUNA", id_suna=id_suna,
            fecha_ingreso=datetime.now(ZONA_ARGENTINA).date(), establecimiento=establecimiento,
            establecimiento_id=establecimiento_id,
            solicitante=solicitante, motivo=motivo, prioridad=prioridad,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc

    try:
        return solicitud_intervencion_service.crear(data, respaldo=(nombre, png), usuario=actor.nombre)
    except NumeroSolicitudDuplicadoError as exc:
        existentes = solicitud_intervencion_service.listar(id_suna=id_suna, procedencia="SUNA")
        if existentes:
            raise HTTPException(409, "Ya existe una solicitud con ese ID SUNA.") from exc
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("/{solicitud_id}/respaldo-suna")
def obtener_respaldo_suna(solicitud_id: UUID, descargar: bool = False) -> Response:
    respaldo = solicitud_intervencion_service.obtener_respaldo(str(solicitud_id))
    if respaldo is None:
        raise HTTPException(404, "No se encontró el respaldo SUNA.")
    nombre, png = respaldo
    disposicion = "attachment" if descargar else "inline"
    return Response(png, media_type="image/png", headers={
        "Content-Disposition": f'{disposicion}; filename="{nombre}"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
    })


@router.put(
    "/{solicitud_id}",
    response_model=SolicitudIntervencionRead,
    status_code=status.HTTP_200_OK,
)
def actualizar_solicitud(
    solicitud_id: str,
    data: SolicitudIntervencionUpdate,
) -> SolicitudIntervencionRead:
    try:
        return solicitud_intervencion_service.actualizar(
            solicitud_id,
            data,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitud de Intervención no encontrada",
        ) from exc
    except NumeroSolicitudDuplicadoError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.get("", response_model=list[SolicitudIntervencionRead])
def listar_solicitudes(
    numero_solicitud: str | None = None,
    id_suna: str | None = None,
    procedencia: str | None = None,
    establecimiento: str | None = None,
    estado: str | None = None,
) -> list[SolicitudIntervencionRead]:
    return solicitud_intervencion_service.listar(
        numero_solicitud=numero_solicitud,
        id_suna=id_suna,
        procedencia=procedencia,
        establecimiento=establecimiento,
        estado=estado,
    )


@router.get("/{solicitud_id}", response_model=SolicitudIntervencionRead)
def obtener_solicitud(solicitud_id: str) -> SolicitudIntervencionRead:
    try:
        return solicitud_intervencion_service.obtener_por_id(solicitud_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitud de Intervención no encontrada",
        ) from exc


@router.get(
    "/{solicitud_id}/timeline",
    response_model=list[EventoTimelineSolicitudRead],
)
def listar_timeline_solicitud(
    solicitud_id: str,
) -> list[EventoTimelineSolicitudRead]:
    try:
        return timeline_solicitud_service.obtener(solicitud_id)
    except SolicitudTimelineInexistenteError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Solicitud de Intervención no encontrada",
        ) from exc
