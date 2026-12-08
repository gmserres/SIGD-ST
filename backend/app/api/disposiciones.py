import re

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from app.composition.disposicion import disposicion_repository
from app.core.settings import STORAGE_DIR
from app.core.storage import resolver_archivo_privado

from app.composition.formalizacion_disposicion import (
    formalizacion_disposicion_service,
)
from app.repositories.formalizacion_disposicion_persistence import (
    DisposicionNoEncontradaAlFormalizarError,
    DisposicionYaFormalizadaError,
    ExpedienteDisposicionNoEncontradoError,
    FechaFormalizacionAnteriorAEmisionError,
)
from app.schemas.disposicion import DisposicionEmitidaRead
from app.schemas.formalizacion_disposicion import (
    FormalizacionDisposicionCreate,
)
from app.services.formalizacion_disposicion import (
    FechaFormalizacionFuturaError,
)
from app.domain.finalizacion_expediente import ExpedienteTerminalError
from app.domain.disposicion import normalizar_numero_disposicion
from app.services.historial import historial_service


router = APIRouter()

@router.get("/{id_disposicion}/descargar")
def descargar_disposicion(id_disposicion: str):
    disposicion = disposicion_repository.obtener_por_id(id_disposicion)
    if disposicion is None or not disposicion.ruta_docx:
        raise HTTPException(status_code=404, detail="Disposición o archivo no encontrado.")
    ruta = resolver_archivo_privado(
        STORAGE_DIR / disposicion.ruta_docx, STORAGE_DIR / "exports", disposicion.expediente_id
    )
    if ruta is None or ruta.suffix.lower() != ".docx":
        raise HTTPException(status_code=404, detail="Archivo de la disposición no encontrado.")
    nombre = ruta.name
    if disposicion.fondo_interviniente.upper().replace(" ", "_") == "FONDO_COMPENSADOR":
        numero = normalizar_numero_disposicion(disposicion.numero_disposicion)
        coincidencia = re.fullmatch(r"(.+?)[/-]([0-9]{4})", numero)
        if coincidencia:
            numero, anio = coincidencia.groups()
        else:
            anio = str(disposicion.fecha_emision.year)
        numero_seguro = re.sub(r"[^0-9A-Za-z_-]+", "_", numero).strip("_")
        nombre = f"DISPOSICION_FC_{numero_seguro}-{anio}.docx"
    return FileResponse(
        path=ruta, filename=nombre,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.post(
    "/{id_disposicion}/formalizacion",
    response_model=DisposicionEmitidaRead,
)
def formalizar_disposicion(
    id_disposicion: str,
    data: FormalizacionDisposicionCreate,
):
    try:
        resultado = formalizacion_disposicion_service.formalizar(
            id_disposicion,
            data.fecha_formalizacion,
        )
        historial_service.registrar(
            resultado.expediente_id, "DISPOSICION_FORMALIZADA",
            fecha_administrativa=data.fecha_formalizacion,
            entidad_tipo="DISPOSICION", entidad_id=id_disposicion,
            documento_op_id=resultado.documento_op_id,
            detalle=f"Disposición {resultado.numero_disposicion}",
        )
        return resultado
    except (
        DisposicionNoEncontradaAlFormalizarError,
        ExpedienteDisposicionNoEncontradoError,
    ) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except (DisposicionYaFormalizadaError, ExpedienteTerminalError) as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except (
        FechaFormalizacionFuturaError,
        FechaFormalizacionAnteriorAEmisionError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
