from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.composition.contrataciones import contrataciones_service
from app.core.security import requerir_responsable_contractual, usuario_actual
from app.schemas.auth import UsuarioRead
from app.schemas.contratacion import AnulacionContratacionCreate, ContratacionCreate, ContratacionRead, EconomiaExpedienteRead, InvalidacionOPCreate, ModificacionContractualCreate, ModificacionContractualRead
from app.services.contrataciones import ContratacionConflictoError
from app.services.historial import historial_service


router = APIRouter()


@router.get("/expedientes/{expediente_id}/contrataciones", response_model=list[ContratacionRead])
def listar(expediente_id: str, _user: Annotated[UsuarioRead, Depends(usuario_actual)]):
    return contrataciones_service.listar(expediente_id)


@router.get("/expedientes/{expediente_id}/economia", response_model=EconomiaExpedienteRead)
def economia(expediente_id: str, _user: Annotated[UsuarioRead, Depends(usuario_actual)]):
    return contrataciones_service.economia_expediente(expediente_id)


@router.get("/{contratacion_id}/historial", response_model=list[ModificacionContractualRead])
def historial(contratacion_id: str, _user: Annotated[UsuarioRead, Depends(usuario_actual)]):
    try:
        return contrataciones_service.historial(contratacion_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Contratación no encontrada.") from exc


@router.post("/expedientes/{expediente_id}/contrataciones", response_model=ContratacionRead, status_code=status.HTTP_201_CREATED)
def crear(
    expediente_id: str, data: ContratacionCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        resultado = contrataciones_service.crear(expediente_id, data, actor)
        historial_service.registrar(
            expediente_id, "CONTRATACION_CREADA", usuario=actor.nombre,
            usuario_id=actor.id, entidad_tipo="CONTRATACION",
            entidad_id=resultado.id,
            detalle=f"Proveedor {resultado.proveedor_razon_social}; importe original {resultado.importe_original}.",
        )
        return resultado
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Expediente no encontrado.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{contratacion_id}/modificaciones", response_model=ContratacionRead)
def modificar(
    contratacion_id: str, data: ModificacionContractualCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        resultado = contrataciones_service.modificar(contratacion_id, data, actor)
        cambios = contrataciones_service.historial(contratacion_id)
        cambio = cambios[-1] if cambios else None
        historial_service.registrar(
            resultado.expediente_id, "CONTRATACION_MODIFICADA",
            usuario=actor.nombre, usuario_id=actor.id,
            entidad_tipo="CONTRATACION", entidad_id=contratacion_id,
            motivo=data.motivo,
            detalle=(
                f"Importe anterior {cambio.importe_anterior}; importe nuevo {cambio.importe_nuevo}."
                if cambio else None
            ),
        )
        return resultado
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Contratación no encontrada.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{contratacion_id}/anulacion", status_code=status.HTTP_204_NO_CONTENT)
def anular(
    contratacion_id: str, data: AnulacionContratacionCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        expediente_id = contrataciones_service.anular(contratacion_id, data.motivo, actor)
        historial_service.registrar(
            expediente_id, "CONTRATACION_ANULADA", usuario=actor.nombre,
            usuario_id=actor.id, entidad_tipo="CONTRATACION",
            entidad_id=contratacion_id, motivo=data.motivo,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Contratación no encontrada.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/ordenes-pago/{documento_id}/invalidacion", status_code=status.HTTP_204_NO_CONTENT)
def invalidar_op(
    documento_id: str, data: InvalidacionOPCreate,
    actor: Annotated[UsuarioRead, Depends(requerir_responsable_contractual)],
):
    try:
        expediente_id = contrataciones_service.invalidar_op(documento_id, data.motivo, actor)
        historial_service.registrar(
            expediente_id, "OP_INVALIDADA", usuario=actor.nombre,
            usuario_id=actor.id, entidad_tipo="DOCUMENTO",
            entidad_id=documento_id, documento_op_id=documento_id,
            motivo=data.motivo,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Liquidación de Pago no encontrada.") from exc
    except ContratacionConflictoError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
