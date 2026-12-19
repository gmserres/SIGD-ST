from sqlalchemy import Boolean, String, true
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base


class EstablecimientoModel(Base):
    __tablename__ = "establecimientos"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    clave_provincial: Mapped[str | None] = mapped_column(String(64), unique=True)
    cuee: Mapped[str | None] = mapped_column(String(64), unique=True)
    nivel: Mapped[str | None] = mapped_column(String(80))
    direccion: Mapped[str | None] = mapped_column(String(240))
    localidad: Mapped[str | None] = mapped_column(String(120))
    ambito: Mapped[str | None] = mapped_column(String(40))
    nombre_completo: Mapped[str] = mapped_column(String(240))
    nombre_abreviado: Mapped[str] = mapped_column(String(120))
    tipo: Mapped[str] = mapped_column(String(120))
    numero: Mapped[str | None] = mapped_column(String(32))
    activo: Mapped[bool] = mapped_column(Boolean, server_default=true())
