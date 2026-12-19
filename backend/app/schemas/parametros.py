from datetime import date
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

Ejercicio = Annotated[int, Field(ge=1900, le=9999)]
TextoInstitucional = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class ParametrosInstitucionalesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    ejercicio: Ejercicio
    organismo: TextoInstitucional
    codigo_distrito: Annotated[str, Field(pattern=r"^[0-9]{3}$")]
    distrito: TextoInstitucional
    localidad: TextoInstitucional
    provincia: TextoInstitucional
    dependencia: TextoInstitucional
    moneda: Annotated[str, Field(pattern=r"^[A-Z]{3}$")]
    zona_horaria: TextoInstitucional

    @field_validator("zona_horaria")
    @classmethod
    def validar_zona(cls, valor: str) -> str:
        try:
            ZoneInfo(valor)
        except (ValueError, ZoneInfoNotFoundError) as exc:
            raise ValueError("Indicá una zona horaria IANA válida.") from exc
        return valor


class ParametrosInstitucionalesUpdate(ParametrosInstitucionalesRead):
    motivo: TextoInstitucional


class CierreVigenciaUC(BaseModel):
    fecha_fin_vigencia: date
    motivo: TextoInstitucional
