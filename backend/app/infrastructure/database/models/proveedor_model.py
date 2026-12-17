from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base


class ProveedorModel(Base):
    __tablename__ = "proveedores"
    __table_args__ = (
        CheckConstraint("cuit ~ '^[0-9]{11}$'", name="ck_proveedores_cuit_ascii").ddl_if(dialect="postgresql"),
        CheckConstraint("length(trim(razon_social)) BETWEEN 1 AND 255", name="ck_proveedores_razon_social"),
        UniqueConstraint(
            "cuit",
            name="uq_proveedores_cuit",
        ),
    )

    id_proveedor: Mapped[str] = mapped_column(
        Uuid(as_uuid=False),
        primary_key=True,
    )
    cuit: Mapped[str] = mapped_column(
        String(11),
        nullable=False,
    )
    razon_social: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
    )
    activo: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
    )


class ProveedorActuacionModel(Base):
    __tablename__ = "historial_proveedores"
    __table_args__ = (Index("ix_historial_proveedores_proveedor_id", "proveedor_id", "id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    proveedor_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey("proveedores.id_proveedor", ondelete="RESTRICT"),
    )
    accion: Mapped[str] = mapped_column(String(32))
    registrada_en: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    usuario_id: Mapped[str] = mapped_column(String(36), ForeignKey("usuarios.id", ondelete="RESTRICT"))
    usuario_nombre: Mapped[str] = mapped_column(String(255))
    valor_anterior: Mapped[str | bool | None] = mapped_column(JSON)
    valor_nuevo: Mapped[str | bool] = mapped_column(JSON)
    motivo: Mapped[str | None] = mapped_column(Text)
