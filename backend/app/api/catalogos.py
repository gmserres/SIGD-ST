import csv

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from app.core.security import requerir_administrador, requerir_responsable_contractual
from app.core.plantillas_documentales import catalogo_plantillas_documentales
from app.schemas.establecimiento import EstablecimientoCreate, EstablecimientoRead, EstablecimientoUpdate, EstadoEstablecimiento
from app.services.catalogos import LIMITE_CSV, CodigoEstablecimientoDuplicado, catalogo_service

router = APIRouter()

# Catálogos temporales de demostración.
# Sus valores no representan definiciones funcionales definitivas.
AUTORIDADES_DECISORAS_TEMPORALES = [
    "Secretario Técnico",
    "Tesorero",
    "Secretaria Administrativa",
    "Presidente",
]

RESULTADOS_DECISION_TEMPORALES = [
    "Aprobar intervención",
    "Rechazar intervención",
    "Solicitar información adicional",
]

FONDOS_INTERVINIENTES = (
    {"codigo": "FONDO_COMPENSADOR", "denominacion": "Fondo Compensador", "operativo": True},
    {"codigo": "CUFP", "denominacion": "CUFP", "operativo": False},
    {"codigo": "OTRO", "denominacion": "Otro", "operativo": False},
)

FONDOS_INSTITUCIONALES = (
    {"codigo": "FC", "denominacion": "Fondo Compensador", "operativo": True},
    {"codigo": "CUFP", "denominacion": "Cuenta Única de Fondos Presupuestarios", "operativo": False},
    {"codigo": "SAE", "denominacion": "Servicio Alimentario Escolar", "operativo": False},
    {"codigo": "FP", "denominacion": "Fondos Propios", "operativo": False},
)

administracion = [Depends(requerir_administrador)]


@router.post("/establecimientos", response_model=EstablecimientoRead, dependencies=administracion)
def crear_establecimiento(data: EstablecimientoCreate):
    try:
        return catalogo_service.crear_establecimiento(data)
    except CodigoEstablecimientoDuplicado as exc:
        raise HTTPException(409, str(exc)) from exc

@router.get("/establecimientos", response_model=list[EstablecimientoRead])
def listar_establecimientos(buscar: str = Query("", max_length=240)):
    return catalogo_service.listar_establecimientos(buscar)


@router.get("/establecimientos/administracion", response_model=list[EstablecimientoRead], dependencies=administracion)
def administrar_establecimientos(buscar: str = Query("", max_length=240)):
    return catalogo_service.listar_establecimientos(buscar, incluir_inactivos=True)


@router.post("/establecimientos/importacion", dependencies=administracion)
def importar_establecimientos(archivo: UploadFile = File(...), confirmacion: str | None = Form(None)):
    try:
        return catalogo_service.importar_csv(archivo.file.read(LIMITE_CSV + 1), confirmacion)
    except CodigoEstablecimientoDuplicado as exc:
        raise HTTPException(409, str(exc)) from exc
    except UnicodeDecodeError as exc:
        raise HTTPException(422, "Guardá el archivo como CSV UTF-8.") from exc
    except (ValueError, csv.Error) as exc:
        raise HTTPException(422, str(exc)) from exc


@router.put("/establecimientos/{identificador}", response_model=EstablecimientoRead, dependencies=administracion)
def modificar_establecimiento(identificador: str, data: EstablecimientoUpdate):
    try:
        return catalogo_service.modificar(identificador, data)
    except CodigoEstablecimientoDuplicado as exc:
        raise HTTPException(409, str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(404, "Establecimiento inexistente.") from exc


@router.patch("/establecimientos/{identificador}/estado", response_model=EstablecimientoRead, dependencies=administracion)
def cambiar_estado_establecimiento(identificador: str, data: EstadoEstablecimiento):
    try:
        return catalogo_service.cambiar_estado(identificador, data.activo)
    except KeyError as exc:
        raise HTTPException(404, "Establecimiento inexistente.") from exc

@router.get("/autoridades-decisoras", response_model=list[str])
def listar_autoridades_decisoras():
    return AUTORIDADES_DECISORAS_TEMPORALES

@router.get("/resultados-decision", response_model=list[str])
def listar_resultados_decision():
    return RESULTADOS_DECISION_TEMPORALES

@router.get("/fondos-intervinientes", response_model=list[str])
def listar_fondos_intervinientes():
    return [fondo["codigo"] for fondo in FONDOS_INTERVINIENTES]


@router.get("/fondos-operativos")
def listar_catalogo_fondos():
    return FONDOS_INTERVINIENTES


@router.get("/fondos-institucionales")
def listar_fondos_institucionales():
    return FONDOS_INSTITUCIONALES


@router.get("/plantillas-documentales", dependencies=[Depends(requerir_responsable_contractual)])
def listar_plantillas_documentales():
    return catalogo_plantillas_documentales()
