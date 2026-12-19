from typing import Annotated, Literal

from fastapi import APIRouter, Query

from app.composition.expediente import session_factory
from app.composition.proxima_accion_expediente import proxima_accion_expediente_service
from app.schemas.mesa_control import IndicadorMesa, MesaControlRead, TipoMesa
from app.services.mesa_control import MesaControlService


router = APIRouter()
servicio = MesaControlService(session_factory, proxima_accion_expediente_service)


@router.get("", response_model=MesaControlRead)
def consultar_mesa(
    indicador: IndicadorMesa | None = None,
    tipo: TipoMesa | None = None,
    fondo: Annotated[str | None, Query(max_length=64)] = None,
    prioridad: Annotated[str | None, Query(max_length=100)] = None,
    accion: Annotated[str | None, Query(max_length=64)] = None,
    buscar: Annotated[str, Query(max_length=180)] = "",
    orden: Literal["prioridad", "antiguos", "recientes"] = "prioridad",
    pagina: Annotated[int, Query(ge=1, le=10000)] = 1,
    por_pagina: Annotated[int, Query(ge=1, le=50)] = 15,
):
    return servicio.consultar(
        indicador=indicador, tipo=tipo, fondo=fondo, prioridad=prioridad, accion=accion,
        buscar=buscar, orden=orden, pagina=pagina, por_pagina=por_pagina,
    )
