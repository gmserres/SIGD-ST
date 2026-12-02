from datetime import date, datetime
from pydantic import BaseModel

class HistorialRead(BaseModel):
    id: str
    expediente_id: str
    accion: str
    usuario: str
    fecha: datetime
    fecha_administrativa: date | None = None
    usuario_id: str | None = None
    entidad_tipo: str | None = None
    entidad_id: str | None = None
    documento_op_id: str | None = None
    motivo: str | None = None
    detalle: str | None = None
