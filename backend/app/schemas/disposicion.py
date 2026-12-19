from datetime import date, datetime
from typing import Literal
from decimal import Decimal
from pydantic import BaseModel, Field, computed_field
from app.schemas.parametros import Ejercicio

from app.domain.habilitacion_proveedor_op import (
    EstadoHabilitacionProveedorOP,
)


class DisposicionRead(BaseModel):
    id_borrador: str | None = None
    version: int | None = None
    creado_por: str | None = None
    actualizado_por: str | None = None
    actualizado_por_nombre: str | None = None
    modificado_manualmente: bool = False
    huella_origen: str | None = Field(default=None, exclude=True)
    expediente_id: str
    documento_op_id: str | None = None
    control_proveedor_op_id: str | None = None
    seleccion_proveedor_id: str | None = None
    contratacion_id: str | None = None
    proveedor_definitivo_id: str | None = None
    proveedor_definitivo_cuit: str | None = None
    proveedor_definitivo_razon_social: str | None = None
    ejercicio: Ejercicio | None = None
    ejercicio_imputacion: Ejercicio | None = None
    fecha_disposicion: date | None = None
    estado_habilitacion_actual: EstadoHabilitacionProveedorOP | None = None
    obsoleto: bool = False
    numero_disposicion: str | None
    estado: str
    visto: str
    considerando: str
    dispone: str
    observaciones_ia: list[str]
    creado: datetime
    actualizado: datetime


class DisposicionUpdate(BaseModel):
    ejercicio: Ejercicio | None = None
    ejercicio_imputacion: Ejercicio | None = None
    fecha_disposicion: date | None = None
    version: int | None = Field(default=None, ge=1)
    numero_disposicion: str | None = Field(default=None, max_length=255)
    visto: str | None = None
    considerando: str | None = None
    dispone: str | None = None


class TextoBorradorConfirmado(BaseModel):
    visto: str
    considerando: str
    dispone: str


class DisposicionEmitirCreate(BaseModel):
    numero_disposicion: str = Field(min_length=1, max_length=255)
    texto_confirmado: TextoBorradorConfirmado | None = None
    version_borrador: int | None = Field(default=None, ge=1)


class DisposicionEmitidaRead(BaseModel):
    id_disposicion: str
    expediente_id: str
    documento_op_id: str | None = None
    control_proveedor_op_id: str | None = None
    seleccion_proveedor_id: str | None = None
    contratacion_id: str | None = None
    proveedor_definitivo_id: str | None = None
    proveedor_definitivo_cuit: str | None = None
    proveedor_definitivo_razon_social: str | None = None
    configuracion_uc_id: str
    numero_disposicion: str
    fecha_emision: datetime
    ejercicio: Ejercicio | None = None
    ejercicio_imputacion: Ejercicio | None = None
    fecha_disposicion: date | None = None
    contexto_uc: dict | None = None
    fondo_interviniente: str
    numero_op: str
    numero_liquidacion: str | None
    proveedor: str
    cuit: str
    importe: Decimal
    objeto: str
    establecimiento: str
    valor_uc_aplicado: Decimal
    cantidad_uc: Decimal
    procedimiento_contratacion: str
    norma_uc: str
    texto_emitido: str
    ruta_docx: str
    fecha_formalizacion: date | None = None
    usuario_registro_formalizacion: str | None = None
    registrado_formalizacion_en: datetime | None = None

    @computed_field
    @property
    def estado_formalizacion(self) -> Literal["PENDIENTE", "FORMALIZADA"]:
        return (
            "FORMALIZADA"
            if self.fecha_formalizacion is not None
            else "PENDIENTE"
        )
