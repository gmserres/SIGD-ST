from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint, Date, DateTime, ForeignKey, Index, JSON, Numeric, String, Text, Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.proveedor_model import ProveedorModel


class ContratacionModel(Base):
    __tablename__ = "contrataciones"
    __table_args__ = (
        CheckConstraint("importe_original > 0", name="ck_contrataciones_importe_original_positivo"),
        CheckConstraint("importe_vigente >= 0", name="ck_contrataciones_importe_vigente_no_negativo"),
        CheckConstraint("estado IN ('VIGENTE', 'ANULADA')", name="ck_contrataciones_estado"),
        Index("ix_contrataciones_expediente", "expediente_id"),
        Index("ix_contrataciones_proveedor", "proveedor_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    expediente_id: Mapped[str] = mapped_column(
        String(32), ForeignKey(ExpedienteModel.id, ondelete="RESTRICT"), nullable=False
    )
    proveedor_id: Mapped[str] = mapped_column(
        Uuid(as_uuid=False), ForeignKey(ProveedorModel.id_proveedor, ondelete="RESTRICT"), nullable=False
    )
    ejercicio: Mapped[int | None]
    encuadre_uc: Mapped[dict | None] = mapped_column(JSON)
    proveedor_cuit: Mapped[str] = mapped_column(String(11), nullable=False)
    proveedor_razon_social: Mapped[str | None] = mapped_column(String(255))
    objeto: Mapped[str] = mapped_column(Text, nullable=False)
    importe_original: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    importe_vigente: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    estado: Mapped[str] = mapped_column(String(16), nullable=False, default="VIGENTE")
    usuario_responsable: Mapped[str] = mapped_column(String(36), nullable=False)
    creada_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class ModificacionContractualModel(Base):
    __tablename__ = "modificaciones_contractuales"
    __table_args__ = (Index("ix_modificaciones_contratacion_fecha", "contratacion_id", "fecha_hora"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    contratacion_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("contrataciones.id", ondelete="RESTRICT"), nullable=False
    )
    importe_anterior: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    importe_nuevo: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    fecha_hora: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    usuario_id: Mapped[str] = mapped_column(String(36), nullable=False)


class IdentificacionOPModel(Base):
    __tablename__ = "identificaciones_op"
    __table_args__ = (Index("ix_identificaciones_op_documento_fecha", "documento_secuencia", "registrada_en"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    documento_secuencia: Mapped[int] = mapped_column(
        ForeignKey("documentos.secuencia", ondelete="RESTRICT"), nullable=False
    )
    numero_anterior: Mapped[str | None] = mapped_column(String(255), nullable=True)
    numero_nuevo: Mapped[str] = mapped_column(String(255), nullable=False)
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    registrada_en: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    usuario_id: Mapped[str] = mapped_column(String(36), nullable=False)
    metodo: Mapped[str] = mapped_column(String(32), nullable=False)
