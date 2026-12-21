from datetime import date
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field
from app.schemas.parametros import TextoInstitucional

from app.domain.configuracion_uc import (
    ConfiguracionUCId,
    RangoProcedimientoUCId,
)


class RangoProcedimientoUCSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_rango: RangoProcedimientoUCId
    configuracion_uc_id: ConfiguracionUCId
    limite_inferior: Decimal
    limite_superior: Decimal
    limite_inferior_inclusivo: bool
    limite_superior_inclusivo: bool
    procedimiento: str
    articulo: str
    inciso: str
    referencia_normativa: str


class ConfiguracionUCSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id_configuracion: ConfiguracionUCId
    fecha_inicio_vigencia: date
    fecha_fin_vigencia: date | None
    valor_uc: Decimal
    moneda: str
    resolucion: str
    organismo_emisor: str
    estado: str
    rangos: tuple[RangoProcedimientoUCSchema, ...]
class RangoUCRegistro(BaseModel):
    limite_inferior: Decimal
    limite_superior: Decimal
    limite_inferior_inclusivo: bool = True
    limite_superior_inclusivo: bool = True
    procedimiento: TextoInstitucional
    articulo: TextoInstitucional
    inciso: TextoInstitucional
    referencia_normativa: TextoInstitucional


class ConfiguracionUCRegistro(BaseModel):
    fecha_inicio_vigencia: date
    fecha_fin_vigencia: date | None = None
    valor_uc: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    moneda: TextoInstitucional
    resolucion: TextoInstitucional
    organismo_emisor: TextoInstitucional
    rangos: list[RangoUCRegistro] = Field(min_length=1)
    motivo: TextoInstitucional


class NuevoValorUC(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fecha_inicio_vigencia: date
    valor_uc: Decimal = Field(gt=0, max_digits=18, decimal_places=4)
    moneda: TextoInstitucional
    resolucion: TextoInstitucional
    organismo_emisor: TextoInstitucional


class PlanNuevoValorUC(BaseModel):
    anterior: ConfiguracionUCSchema | None
    fecha_fin_anterior: date | None
    nuevo: NuevoValorUC
    fecha_institucional: date


class ConfirmacionValorUC(BaseModel):
    plan: PlanNuevoValorUC
