from datetime import datetime

from pydantic import BaseModel, StringConstraints
from typing import Annotated

Motivo = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class ProveedorCreate(BaseModel):
    cuit: str
    razon_social: str


class ProveedorUpdate(BaseModel):
    razon_social: str
    motivo: Motivo


class ProveedorEstadoUpdate(BaseModel):
    activo: bool
    motivo: Motivo


class ProveedorRead(BaseModel):
    id_proveedor: str
    cuit: str
    razon_social: str
    activo: bool

class ProveedorActuacionRead(BaseModel):
    proveedor_id: str
    accion: str
    registrada_en: datetime
    usuario_id: str
    usuario_nombre: str
    valor_anterior: str | bool | None
    valor_nuevo: str | bool
    motivo: str | None
