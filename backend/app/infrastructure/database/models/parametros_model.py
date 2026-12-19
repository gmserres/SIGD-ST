from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base


class ParametrosInstitucionalesModel(Base):
    __tablename__ = "parametros_institucionales"
    __table_args__ = (CheckConstraint("id = 1", name="ck_parametros_institucionales_unicos"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    ejercicio: Mapped[int]
    organismo: Mapped[str] = mapped_column(String(255))
    codigo_distrito: Mapped[str] = mapped_column(String(3))
    distrito: Mapped[str] = mapped_column(String(255))
    localidad: Mapped[str] = mapped_column(String(255))
    provincia: Mapped[str] = mapped_column(String(255))
    dependencia: Mapped[str] = mapped_column(String(255))
    moneda: Mapped[str] = mapped_column(String(3))
    zona_horaria: Mapped[str] = mapped_column(String(255))


class HistorialConfiguracionModel(Base):
    __tablename__ = "historial_configuracion"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    accion: Mapped[str] = mapped_column(String(32))
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.id", ondelete="RESTRICT"))
    registrada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    motivo: Mapped[str] = mapped_column(String(255))
    anterior: Mapped[dict | None] = mapped_column(JSON)
    nuevo: Mapped[dict] = mapped_column(JSON)
