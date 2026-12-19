from pydantic import Field
from app.schemas.contratacion import ContratacionCreate
from app.schemas.expediente import NumerosExpediente


class CrearExpedienteDesdeDecision(NumerosExpediente):
    tipo_tramite: str = "FONDO_COMPENSADOR"
    contrataciones: list[ContratacionCreate] = Field(default_factory=list)
