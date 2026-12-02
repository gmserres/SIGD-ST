from pydantic import BaseModel, Field
from app.schemas.contratacion import ContratacionCreate


class CrearExpedienteDesdeDecision(BaseModel):
    numero_interno: str
    numero_gdeba: str | None = None
    tipo_tramite: str = "FONDO_COMPENSADOR"
    contrataciones: list[ContratacionCreate] = Field(default_factory=list)
