from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text, false
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base


class UsuarioModel(Base):
    __tablename__ = "usuarios"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    nombre: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False, index=True)
    rol: Mapped[str] = mapped_column(String(32), nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    cambio_clave_pendiente: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=false())
    creado_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    actualizado_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class SesionUsuarioModel(Base):
    __tablename__ = "sesiones_usuario"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("usuarios.id", ondelete="CASCADE"), nullable=False, index=True
    )
    creada_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    expira_en: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)
    revocada_en: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class HistorialUsuarioModel(Base):
    __tablename__ = "historial_usuarios"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    responsable_id: Mapped[str | None] = mapped_column(ForeignKey("usuarios.id", ondelete="RESTRICT"))
    usuario_id: Mapped[str] = mapped_column(ForeignKey("usuarios.id", ondelete="RESTRICT"))
    operacion: Mapped[str] = mapped_column(String(32))
    registrada_en: Mapped[datetime] = mapped_column(DateTime)
    anterior: Mapped[dict | None] = mapped_column(JSON)
    nuevo: Mapped[dict | None] = mapped_column(JSON)
    referencia: Mapped[str | None] = mapped_column(String(255))
