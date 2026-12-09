from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.database.base import Base
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.usuario_model import UsuarioModel


class BorradorDisposicionModel(Base):
    __tablename__ = "borradores_disposicion"
    __table_args__ = (
        CheckConstraint("version >= 1", name="ck_borrador_disposicion_version"),
        CheckConstraint("estado IN ('BORRADOR_PLANTILLA', 'EMITIDO')", name="ck_borrador_disposicion_estado"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    expediente_id: Mapped[str] = mapped_column(ForeignKey(ExpedienteModel.id, ondelete="RESTRICT"))
    documento_secuencia: Mapped[int] = mapped_column(ForeignKey(DocumentoModel.secuencia, ondelete="RESTRICT"), unique=True)
    contenido: Mapped[dict] = mapped_column(JSON)
    huella_origen: Mapped[str] = mapped_column(String(64))
    version: Mapped[int] = mapped_column(Integer)
    estado: Mapped[str] = mapped_column(String(24))
    modificado_manualmente: Mapped[bool] = mapped_column(Boolean)
    creado_por: Mapped[str] = mapped_column(ForeignKey(UsuarioModel.id, ondelete="RESTRICT"))
    actualizado_por: Mapped[str] = mapped_column(ForeignKey(UsuarioModel.id, ondelete="RESTRICT"))
    creado: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    actualizado: Mapped[datetime] = mapped_column(DateTime(timezone=True))
