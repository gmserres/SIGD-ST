from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field


class DocumentoCreate(BaseModel):
    tipo: str = Field(..., examples=["OP", "FACTURA", "REMITO", "CONFORMIDAD"])
    nombre_archivo: str
    ruta: str
    observaciones: Optional[str] = None
    tamano_bytes: Optional[int] = None
    mime_type: Optional[str] = None
    contratacion_id: str | None = None


class DocumentoRead(BaseModel):
    id: str
    expediente_id: str
    tipo: str
    nombre_archivo: str
    ruta: str
    fecha_carga: datetime
    observaciones: Optional[str] = None
    tamano_bytes: Optional[int] = None
    mime_type: Optional[str] = None
    contratacion_id: str | None = None
    asociada_en: datetime | None = None
    asociada_por: str | None = None
    importe_bruto_op: Decimal | None = None
    cuit_op: str | None = None
    numero_op: str | None = None
    liquidacion_original: str | None = None
    sustituye_liquidacion_id: str | None = None
    estado_op: str | None = None
    motivo_invalidacion_op: str | None = None
    invalidada_en: datetime | None = None
    invalidada_por: str | None = None
