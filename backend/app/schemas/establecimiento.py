from pydantic import BaseModel, ConfigDict, Field, field_validator


class EstablecimientoCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    clave_provincial: str | None = Field(default=None, max_length=64)
    cuee: str | None = Field(default=None, max_length=64)
    nivel: str | None = Field(default=None, max_length=80)
    direccion: str | None = Field(default=None, max_length=240)
    localidad: str | None = Field(default=None, max_length=120)
    ambito: str | None = Field(default=None, max_length=40)
    nombre_completo: str = Field(min_length=1, max_length=240)
    nombre_abreviado: str = Field(min_length=1, max_length=120)
    tipo: str = Field(min_length=1, max_length=120)
    numero: str | None = Field(default=None, max_length=32)

    @field_validator("clave_provincial", "cuee")
    @classmethod
    def normalizar_codigo(cls, codigo: str | None) -> str | None:
        if not codigo:
            return None
        codigo = codigo.upper()
        if not codigo.isascii() or len(codigo) > 64 or any(caracter.isspace() for caracter in codigo):
            raise ValueError("IngresÃƒÂ¡ el clave provincial sin espacios.")
        return codigo

    @field_validator("nombre_completo", "nombre_abreviado", "tipo", "numero", "clave_provincial")
    @classmethod
    def rechazar_controles(cls, valor: str | None) -> str | None:
        if valor and not valor.isprintable():
            raise ValueError("El campo contiene caracteres de control.")
        return valor


class EstablecimientoRead(EstablecimientoCreate):
    model_config = ConfigDict(from_attributes=True)
    id: str
    activo: bool


class EstadoEstablecimiento(BaseModel):
    activo: bool


class EstablecimientoUpdate(EstablecimientoCreate):
    activo: bool | None = None
