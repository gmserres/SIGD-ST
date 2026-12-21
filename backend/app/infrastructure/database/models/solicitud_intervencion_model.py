from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, LargeBinary, String, Text, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, deferred, mapped_column

from app.infrastructure.database.base import Base


class SolicitudIntervencionModel(Base):
    __tablename__ = "solicitudes_intervencion"
    __table_args__ = (
        UniqueConstraint(
            "numero_solicitud",
            name="uq_solicitudes_intervencion_numero_solicitud",
        ),
    )

    __table_args__ += (
        Index(
            "uq_solicitud_id_suna",
            text("trim(id_suna)"),
            unique=True,
            postgresql_where=text("upper(trim(procedencia)) = 'SUNA'"),
            sqlite_where=text("upper(trim(procedencia)) = 'SUNA'"),
        ),
    )

    respaldo_png: Mapped[bytes | None] = deferred(mapped_column(LargeBinary))
    respaldo_nombre: Mapped[str | None] = mapped_column(String(64))
    usuario_ingreso: Mapped[str | None] = mapped_column(String())

    id_solicitud: Mapped[str] = mapped_column(
        UUID(as_uuid=False),
        primary_key=True,
    )
    numero_solicitud: Mapped[str] = mapped_column(String(), nullable=False)
    procedencia: Mapped[str] = mapped_column(String(), nullable=False)
    id_suna: Mapped[str | None] = mapped_column(String(), nullable=True)
    creado: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=func.now())
    fecha_ingreso: Mapped[date] = mapped_column(Date, nullable=False)
    establecimiento: Mapped[str] = mapped_column(String(), nullable=False)
    establecimiento_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("establecimientos.id", name="fk_solicitud_establecimiento", ondelete="RESTRICT"),
        index=True,
    )
    solicitante: Mapped[str] = mapped_column(String(), nullable=False)
    motivo: Mapped[str] = mapped_column(Text, nullable=False)
    prioridad: Mapped[str] = mapped_column(String(), nullable=False)
    estado: Mapped[str] = mapped_column(String(), nullable=False)
