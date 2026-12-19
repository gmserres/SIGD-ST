from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel


class HistorialExpedienteModel(Base):
    __tablename__ = "historial_expedientes"
    __table_args__ = (
        CheckConstraint("length(trim(accion)) > 0", name="ck_historial_expedientes_accion_no_vacia"),
        CheckConstraint("length(trim(usuario)) > 0", name="ck_historial_expedientes_usuario_no_vacio"),
        Index("ix_historial_expedientes_fecha", "expediente_id", "registrado_en", "id"),
        Index("ix_historial_expedientes_entidad", "entidad_tipo", "entidad_id"),
    )

    id: Mapped[str] = mapped_column(Uuid(as_uuid=False), primary_key=True)
    expediente_id: Mapped[str] = mapped_column(
        String(32), ForeignKey(ExpedienteModel.id, ondelete="RESTRICT"), nullable=False
    )
    accion: Mapped[str] = mapped_column(String(100), nullable=False)
    fecha_administrativa: Mapped[date | None] = mapped_column(Date, nullable=True)
    registrado_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    usuario_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=True
    )
    usuario: Mapped[str] = mapped_column(String(255), nullable=False)
    entidad_tipo: Mapped[str | None] = mapped_column(String(64), nullable=True)
    entidad_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    documento_op_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    documento_op_secuencia: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("documentos.secuencia", ondelete="RESTRICT"),
        nullable=True,
    )
    motivo: Mapped[str | None] = mapped_column(Text, nullable=True)
    detalle: Mapped[str | None] = mapped_column(Text, nullable=True)
