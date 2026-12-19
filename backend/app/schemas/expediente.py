from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, Field, field_validator
from unicodedata import category

from app.schemas.parametros import Ejercicio
from app.domain.estados import EstadoExpediente
from app.schemas.contratacion import ContratacionCreate


class NumerosExpediente(BaseModel):
    ejercicio: Ejercicio | None = None
    numero_interno: str = Field(default="", examples=["033-188/2025"])
    numero_gdeba: Optional[str] = Field(default=None)

    @field_validator("numero_interno", "numero_gdeba", mode="before")
    @classmethod
    def normalizar_numero(cls, value, info):
        if value is None:
            value = ""
        if not isinstance(value, str) or any(
            category(char).startswith("C") and char not in "\t\r\n" for char in value
        ):
            raise ValueError("Ingrese un número de expediente válido.")
        numero = " ".join(value.split())
        if len(numero) > 255 or (numero and not any(char.isalnum() for char in numero)):
            raise ValueError("Ingrese un número de expediente válido de hasta 255 caracteres.")
        return numero or ("" if info.field_name == "numero_interno" else None)


class ExpedienteCreate(NumerosExpediente):
    solicitud_intervencion_id: str | None = None
    decision_administrativa_id: str | None = None
    configuracion_uc_id: str | None = None
    id_suna: Optional[str] = Field(default=None, examples=["45872"])
    tipo_tramite: str = Field(default="FONDO_COMPENSADOR")
    establecimiento: Optional[str] = Field(default=None, examples=["EP N° 2"])
    objeto: Optional[str] = Field(default=None, examples=["Recambio total de cañerías de agua fría"])
    numero_disposicion: Optional[str] = Field(default=None, examples=["201/2025"])
    establecimiento_ids: list[str] = Field(default_factory=list)
    contrataciones: list[ContratacionCreate] = Field(default_factory=list)


class ExpedienteUpdate(BaseModel):
    id_suna: Optional[str] = None
    establecimiento: Optional[str] = None
    objeto: Optional[str] = None
    numero_disposicion: Optional[str] = None


class ExpedienteRead(BaseModel):
    ejercicio: Ejercicio | None = None
    id: str
    numero_interno: str
    numero_gdeba: Optional[str]
    solicitud_intervencion_id: str | None = None
    decision_administrativa_id: str | None = None
    configuracion_uc_id: str | None = None
    id_suna: Optional[str]
    tipo_tramite: str
    estado: EstadoExpediente
    establecimiento: Optional[str]
    establecimiento_ids: list[str] = Field(default_factory=list)
    objeto: Optional[str]
    numero_disposicion: Optional[str]
    creado: datetime
    fecha_firma: date | None = None
    usuario_registro_firma: str | None = None
    fecha_archivo: date | None = None
    usuario_registro_archivo: str | None = None
    fecha_cierre: date | None = None
    usuario_registro_cierre: str | None = None
    registrado_cierre_en: datetime | None = None
    fecha_desistimiento: date | None = None
    usuario_registro_desistimiento: str | None = None
    registrado_desistimiento_en: datetime | None = None
    motivo_desistimiento: str | None = None
