from datetime import timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.infrastructure.database.models.historial_expediente_model import HistorialExpedienteModel
from app.schemas.historial import HistorialRead


class PostgresHistorialExpedienteRepository:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def guardar(self, evento: HistorialRead) -> None:
        with self._session_factory() as session:
            session.add(HistorialExpedienteModel(
                id=evento.id,
                expediente_id=evento.expediente_id,
                accion=evento.accion,
                fecha_administrativa=evento.fecha_administrativa,
                registrado_en=evento.fecha,
                usuario_id=evento.usuario_id,
                usuario=evento.usuario,
                entidad_tipo=evento.entidad_tipo,
                entidad_id=evento.entidad_id,
                documento_op_id=evento.documento_op_id,
                documento_op_secuencia=_secuencia_documento(evento.documento_op_id),
                motivo=evento.motivo,
                detalle=evento.detalle,
            ))
            session.commit()

    def listar_por_expediente(self, expediente_id: str) -> list[HistorialRead]:
        with self._session_factory() as session:
            modelos = session.scalars(
                select(HistorialExpedienteModel)
                .where(HistorialExpedienteModel.expediente_id == expediente_id)
                .order_by(HistorialExpedienteModel.registrado_en, HistorialExpedienteModel.id)
            ).all()
            return [HistorialRead(
                id=model.id,
                expediente_id=model.expediente_id,
                accion=model.accion,
                fecha_administrativa=model.fecha_administrativa,
                fecha=(
                    model.registrado_en.replace(tzinfo=timezone.utc)
                    if model.registrado_en.tzinfo is None
                    else model.registrado_en
                ),
                usuario_id=model.usuario_id,
                usuario=model.usuario,
                entidad_tipo=model.entidad_tipo,
                entidad_id=model.entidad_id,
                documento_op_id=model.documento_op_id,
                motivo=model.motivo,
                detalle=model.detalle,
            ) for model in modelos]


def _secuencia_documento(documento_op_id: str | None) -> int | None:
    if not documento_op_id or not documento_op_id.startswith("DOC-"):
        return None
    sufijo = documento_op_id.removeprefix("DOC-")
    return int(sufijo) if sufijo.isdigit() else None
