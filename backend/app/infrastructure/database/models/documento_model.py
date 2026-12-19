from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    JSON,
    String,
    Text,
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
        CheckConstraint(
            "(liquidacion_distrito IS NULL AND liquidacion_fondo IS NULL AND liquidacion_original IS NULL) OR "
            "(tipo = 'OP' AND liquidacion_distrito IS NOT NULL AND liquidacion_fondo IS NOT NULL "
            "AND liquidacion_original IS NOT NULL AND numero_op IS NOT NULL)",
            name="ck_documentos_identidad_liquidacion_completa",
        ),
        CheckConstraint(
            "liquidacion_distrito IS NULL OR "
            "(liquidacion_distrito ~ '^[0-9]{3}$' AND numero_op ~ '^[1-9][0-9]{3}-[1-9][0-9]{0,17}$')",
            name="ck_documentos_liquidacion_formato_canonico",
        ).ddl_if(dialect="postgresql"),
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
        Index(
            "uq_documentos_liquidacion_vigente",
            "liquidacion_distrito", "liquidacion_fondo", "numero_op",
            unique=True,
            postgresql_where=text("tipo = 'OP' AND estado_op = 'VIGENTE' AND liquidacion_distrito IS NOT NULL"),
            sqlite_where=text("tipo = 'OP' AND estado_op = 'VIGENTE' AND liquidacion_distrito IS NOT NULL"),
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
    contexto_uc: Mapped[dict | None] = mapped_column(JSON)
    ejercicio_imputacion: Mapped[int | None]
    numero_op: Mapped[str | None] = mapped_column(String(255), nullable=True)
    liquidacion_distrito: Mapped[str | None] = mapped_column(String(3))
    liquidacion_fondo: Mapped[str | None] = mapped_column(String(64))
    liquidacion_original: Mapped[str | None] = mapped_column(String(255))
    sustituye_liquidacion_secuencia: Mapped[int | None] = mapped_column(
        ForeignKey("documentos.secuencia", ondelete="RESTRICT"),
    )
    estado_op: Mapped[str] = mapped_column(String(32), nullable=False, default="VIGENTE")
    motivo_invalidacion_op: Mapped[str | None] = mapped_column(Text, nullable=True)
    invalidada_en: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    invalidada_por: Mapped[str | None] = mapped_column(String(36), nullable=True)

    @property
    def id(self) -> str:
        return f"DOC-{self.secuencia:06d}"
