from datetime import date, datetime
from decimal import Decimal

from app.schemas.parametros import Ejercicio
from pydantic import BaseModel, Field, field_validator


class ContratacionCreate(BaseModel):
    ejercicio: Ejercicio | None = None
    proveedor_id: str
    objeto: str = Field(min_length=1, max_length=4000)
    importe_contratado: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    fecha: date

    @field_validator("objeto")
    @classmethod
    def objeto_no_vacio(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El objeto de contratación es obligatorio.")
        return value


class ModificacionContractualCreate(BaseModel):
    importe_nuevo: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    motivo: str = Field(min_length=1, max_length=4000)

    @field_validator("motivo")
    @classmethod
    def motivo_no_vacio(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El motivo es obligatorio.")
        return value


class InvalidacionOPCreate(BaseModel):
    motivo: str = Field(min_length=1, max_length=4000)

    @field_validator("motivo")
    @classmethod
    def motivo_no_vacio(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El motivo es obligatorio.")
        return value


class AnulacionContratacionCreate(BaseModel):
    motivo: str = Field(min_length=1, max_length=4000)

    @field_validator("motivo")
    @classmethod
    def motivo_no_vacio(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El motivo es obligatorio.")
        return value


class AsociacionContractualCreate(BaseModel):
    contratacion_id: str


class IdentificacionOPCreate(BaseModel):
    numero_op: str = Field(min_length=1, max_length=255)
    motivo: str = Field(min_length=1, max_length=4000)
    verificado_documento_original: bool

    @field_validator("numero_op")
    @classmethod
    def numero_verificable(cls, value: str) -> str:
        value = " ".join(value.strip().split())
        if not value or not any(character.isdigit() for character in value):
            raise ValueError("El número de la Liquidación de Pago debe transcribirse del documento original y contener dígitos.")
        return value

    @field_validator("motivo")
    @classmethod
    def motivo_obligatorio(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("El motivo de regularización es obligatorio.")
        return value

    @field_validator("verificado_documento_original")
    @classmethod
    def confirmar_documento_original(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError("Debe confirmar que transcribió el número desde el documento original.")
        return value


class ModificacionContractualRead(BaseModel):
    id: str
    contratacion_id: str
    importe_anterior: Decimal
    importe_nuevo: Decimal
    motivo: str
    fecha_hora: datetime
    usuario_id: str
    usuario: str | None = None


class ContratacionRead(BaseModel):
    ejercicio: Ejercicio | None = None
    id: str
    expediente_id: str
    proveedor_id: str
    proveedor_cuit: str
    proveedor_razon_social: str
    objeto: str
    importe_original: Decimal
    importe_vigente: Decimal
    importe_op_validas: Decimal
    importe_op_formalizadas: Decimal
    saldo_pendiente: Decimal
    porcentaje_ejecucion: Decimal
    fecha: date
    estado: str
    usuario_responsable: str
    creada_en: datetime


class EconomiaExpedienteRead(BaseModel):
    importe_contratado: Decimal
    importe_op_validas: Decimal
    importe_op_formalizadas: Decimal
    saldo_pendiente: Decimal
    tiene_contrataciones_registradas: bool


class ProveedorContratadoOPRead(BaseModel):
    contratacion_id: str
    expediente_id: str
    proveedor_id: str
    proveedor_cuit: str
    proveedor_razon_social: str
    proveedor_activo: bool
    estado_contratacion: str
