from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.proxima_accion_expediente import ProximaAccionExpedienteRead


IndicadorMesa = Literal["solicitudes", "activos", "validacion", "disposiciones"]
TipoMesa = Literal["solicitud", "expediente"]
OrdenMesa = Literal["prioridad_recientes", "prioridad", "antiguos", "recientes"]


class ReferenciaMesa(BaseModel):
    tipo: TipoMesa
    id: str
    numero: str


class TrabajoMesa(ReferenciaMesa):
    id_suna: str | None = None
    establecimiento: str | None = None
    concepto: str | None = None
    fondo: str | None = None
    prioridad: str | None = None
    estado: str
    fecha_ingreso: date
    antiguedad: int
    accion_codigo: str
    accion_etiqueta: str
    destino: ProximaAccionExpedienteRead | None = None


class AlertaMesa(ReferenciaMesa):
    categoria: Literal["Bloqueo", "Inconsistencia", "Prioridad"]
    causa: str
    destino: ProximaAccionExpedienteRead | None = None


class ActividadMesa(ReferenciaMesa):
    evento_id: str
    operacion: str
    usuario: str | None = None
    registrado_en: datetime | None = None
    fecha_administrativa: date | None = None


class MesaControlRead(BaseModel):
    indicadores: dict[IndicadorMesa, int]
    trabajos: list[TrabajoMesa]
    total: int
    pagina: int
    por_pagina: int
    prioridades: list[str]
    fondos: list[str]
    acciones: dict[str, str]
    alertas: list[AlertaMesa]
    actividad: list[ActividadMesa]
