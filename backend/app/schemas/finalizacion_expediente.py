from datetime import date
from decimal import Decimal

from pydantic import BaseModel, Field, field_validator

from app.domain.finalizacion_expediente import (
    EstadoHabilitacionCierre,
    EstadoHabilitacionDesistimiento,
)


class OPPendienteCierreRead(BaseModel):
    documento_op_id: str
    nombre_archivo: str
    causa: str


class ContratacionPendienteCierreRead(BaseModel):
    contratacion_id: str
    importe_vigente: Decimal
    importe_op_validas: Decimal
    saldo_pendiente: Decimal
    porcentaje_ejecucion: Decimal


class HabilitacionCierreRead(BaseModel):
    estado: EstadoHabilitacionCierre
    habilitado: bool
    cantidad_op: int
    disposiciones_emitidas: int
    disposiciones_formalizadas: int
    op_pendientes: list[OPPendienteCierreRead]
    mensaje: str
    proxima_accion: str
    importe_contratado: Decimal = Decimal("0")
    importe_op_validas: Decimal = Decimal("0")
    importe_op_formalizadas: Decimal = Decimal("0")
    saldo_pendiente: Decimal = Decimal("0")
    contrataciones_pendientes: list[ContratacionPendienteCierreRead] = Field(
        default_factory=list
    )
    cierre_regular: bool = False


class HabilitacionDesistimientoRead(BaseModel):
    estado: EstadoHabilitacionDesistimiento
    habilitado: bool
    cantidad_op: int
    mensaje: str
    proxima_accion: str


class CierreExpedienteCreate(BaseModel):
    fecha_cierre: date
    confirmacion_completitud: bool

    @field_validator("confirmacion_completitud")
    @classmethod
    def confirmar_literalmente(cls, valor: bool) -> bool:
        if valor is not True:
            raise ValueError("La confirmación de completitud debe ser verdadera.")
        return valor


class DesistimientoExpedienteCreate(BaseModel):
    fecha_desistimiento: date
    motivo_desistimiento: str

    @field_validator("motivo_desistimiento")
    @classmethod
    def motivo_obligatorio(cls, valor: str) -> str:
        normalizado = valor.strip()
        if not normalizado:
            raise ValueError("El motivo de desistimiento es obligatorio.")
        return normalizado


class ReaperturaExpedienteCreate(BaseModel):
    motivo: str = Field(min_length=1, max_length=2000)
    confirmacion_reapertura: bool

    @field_validator("motivo")
    @classmethod
    def motivo_reapertura_obligatorio(cls, valor: str) -> str:
        normalizado = valor.strip()
        if not normalizado:
            raise ValueError("El motivo de reapertura es obligatorio.")
        return normalizado

    @field_validator("confirmacion_reapertura")
    @classmethod
    def confirmar_reapertura_literalmente(cls, valor: bool) -> bool:
        if valor is not True:
            raise ValueError("La confirmación expresa de reapertura debe ser verdadera.")
        return valor
