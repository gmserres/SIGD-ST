from fastapi import APIRouter, HTTPException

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
from app.services.historial import historial_service


router = APIRouter()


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
