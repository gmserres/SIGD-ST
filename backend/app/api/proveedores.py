import csv
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.core.security import requerir_responsable_contractual
from app.schemas.auth import UsuarioRead
from app.services.importacion_proveedores import LIMITE_CSV

from app.composition.proveedor import proveedor_service
from app.domain.proveedor import CuitProveedorDuplicadoError
from app.schemas.proveedor import (
    ProveedorActuacionRead,
    ProveedorCreate,
    ProveedorEstadoUpdate,
    ProveedorRead,
    ProveedorUpdate,
)


router = APIRouter()
ResponsableMaestro = Annotated[UsuarioRead, Depends(requerir_responsable_contractual)]


def _error_datos_invalidos(exc: Exception) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=str(exc),
    )


@router.post(
    "",
    response_model=ProveedorRead,
    status_code=status.HTTP_201_CREATED,
)
def registrar_proveedor(data: ProveedorCreate, actor: ResponsableMaestro) -> ProveedorRead:
    try:
        return proveedor_service.registrar(data, actor)
    except CuitProveedorDuplicadoError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except (TypeError, ValueError) as exc:
        raise _error_datos_invalidos(exc) from exc


@router.get("", response_model=list[ProveedorRead])
def listar_proveedores(
    buscar: str | None = None,
    activo: bool | None = None,
) -> list[ProveedorRead]:
    return proveedor_service.listar(
        buscar=buscar,
        activo=activo,
    )


@router.post("/importacion")
def importar_proveedores(
    actor: ResponsableMaestro, archivo: UploadFile = File(...), confirmacion: str | None = Form(None),
):
    try:
        return proveedor_service.importar_csv(archivo.file.read(LIMITE_CSV + 1), actor, confirmacion)
    except UnicodeDecodeError as exc:
        raise HTTPException(422, "El archivo debe estar codificado como CSV UTF-8.") from exc
    except csv.Error as exc:
        raise HTTPException(422, "El CSV contiene filas o comillas mal formadas.") from exc
    except ValueError as exc:
        raise _error_datos_invalidos(exc) from exc


@router.get("/{proveedor_id}", response_model=ProveedorRead)
def obtener_proveedor(proveedor_id: str) -> ProveedorRead:
    try:
        return proveedor_service.obtener_por_id(proveedor_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proveedor no encontrado.",
        ) from exc


@router.patch("/{proveedor_id}", response_model=ProveedorRead)
def modificar_proveedor(
    proveedor_id: str,
    data: ProveedorUpdate,
    actor: ResponsableMaestro,
) -> ProveedorRead:
    try:
        return proveedor_service.modificar_razon_social(
            proveedor_id,
            data,
            actor,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proveedor no encontrado.",
        ) from exc
    except (TypeError, ValueError) as exc:
        raise _error_datos_invalidos(exc) from exc


@router.patch(
    "/{proveedor_id}/estado",
    response_model=ProveedorRead,
)
def actualizar_estado_proveedor(
    proveedor_id: str,
    data: ProveedorEstadoUpdate,
    actor: ResponsableMaestro,
) -> ProveedorRead:
    try:
        return proveedor_service.actualizar_estado(
            proveedor_id,
            data,
            actor,
        )
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Proveedor no encontrado.",
        ) from exc
    except ValueError as exc:
        raise _error_datos_invalidos(exc) from exc


@router.get("/{proveedor_id}/historial", response_model=list[ProveedorActuacionRead])
def historial_proveedor(proveedor_id: str, _actor: ResponsableMaestro) -> list[ProveedorActuacionRead]:
    try:
        return proveedor_service.historial(proveedor_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado.") from exc
