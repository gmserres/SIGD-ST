from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    Index,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base
from app.infrastructure.database.models.expediente_model import (
    ExpedienteModel,
)


class DocumentoModel(Base):
    __tablename__ = "documentos"
    __table_args__ = (
        Index(
            "ix_documentos_expediente_fecha",
            "expediente_id",
            "fecha_carga",
            "secuencia",
        ),
        Index(
            "uq_documentos_op_numero_vigente",
            "expediente_id",
            "numero_op",
            unique=True,
            postgresql_where=text("tipo = 'OP' AND estado_op = 'VIGENTE' AND numero_op IS NOT NULL"),
            sqlite_where=text("tipo = 'OP' AND estado_op = 'VIGENTE' AND numero_op IS NOT NULL"),
        ),
    )

    secuencia: Mapped[int] = mapped_column(
        Integer,
        primary_key=True,
        autoincrement=True,
    )
    expediente_id: Mapped[str] = mapped_column(
        String(32),
        ForeignKey(ExpedienteModel.id, ondelete="RESTRICT"),
        nullable=False,
    )
    tipo: Mapped[str] = mapped_column(String(64), nullable=False)
    nombre_archivo: Mapped[str] = mapped_column(
        Text,
        nullable=False,
    )
    ruta: Mapped[str] = mapped_column(Text, nullable=False)
    fecha_carga: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
    )
    observaciones: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )
    tamano_bytes: Mapped[int | None] = mapped_column(
        BigInteger,
        nullable=True,
    )
    mime_type: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True,
    )
    contratacion_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("contrataciones.id", ondelete="RESTRICT"), nullable=True
    )
    asociada_en: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    asociada_por: Mapped[str | None] = mapped_column(String(36), nullable=True)
    importe_bruto_op: Mapped[Decimal | None] = mapped_column(Numeric(18, 2), nullable=True)
    cuit_op: Mapped[str | None] = mapped_column(String(11), nullable=True)
    numero_op: Mapped[str | None] = mapped_column(String(255), nullable=True)
    estado_op: Mapped[str] = mapped_column(String(32), nullable=False, default="VIGENTE")
    motivo_invalidacion_op: Mapped[str | None] = mapped_column(Text, nullable=True)
    invalidada_en: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    invalidada_por: Mapped[str | None] = mapped_column(String(36), nullable=True)

    @property
    def id(self) -> str:
        return f"DOC-{self.secuencia:06d}"
