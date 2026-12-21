from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.domain.estados import EstadoExpediente
from app.infrastructure.database.mappers.documento_mapper import (
    a_modelo,
    a_schema,
)
from app.infrastructure.database.models.expediente_model import (
    ExpedienteModel,
)
from app.infrastructure.database.models.contratacion_model import ContratacionModel
from app.infrastructure.database.persistence.validacion_vigencia import (
    MOTIVO_CARGA_OP,
    USUARIO_CAMBIO_MATERIAL,
    invalidar_modelo,
    obtener_modelo_vigente,
)
from app.schemas.documento import DocumentoCreate, DocumentoRead
from app.domain.finalizacion_expediente import (
    ESTADOS_TERMINALES_ORDINARIOS,
    ExpedienteTerminalError,
)


class PostgresCargarOPPersistence:
    def __init__(
        self,
        session_factory: sessionmaker[Session],
    ) -> None:
        self._session_factory = session_factory

    def guardar(
        self,
        expediente_id: str,
        data: DocumentoCreate,
        fecha_carga: datetime,
    ) -> DocumentoRead:
        with self._session_factory() as session:
            try:
                expediente = session.scalar(
                    select(ExpedienteModel)
                    .where(ExpedienteModel.id == expediente_id)
                    .with_for_update()
                )
                if expediente is None:
                    raise KeyError(expediente_id)
                if expediente.estado in ESTADOS_TERMINALES_ORDINARIOS:
                    raise ExpedienteTerminalError(expediente_id, expediente.estado)

                if not data.contratacion_id:
                    raise ValueError("Debe asociar la Liquidación de Pago a una contratación vigente.")
                contratacion = session.scalar(
                    select(ContratacionModel)
                    .where(
                        ContratacionModel.id == data.contratacion_id,
                        ContratacionModel.expediente_id == expediente_id,
                        ContratacionModel.estado == "VIGENTE",
                    )
                    .with_for_update()
                )
                if contratacion is None:
                    raise ValueError("La contratación seleccionada no está vigente en este expediente.")

                vigente = obtener_modelo_vigente(
                    session,
                    expediente_id,
                    bloquear=True,
                )
                if vigente is None:
                    raise ValueError(
                        "Debe completar la validación administrativa vigente "
                        "antes de incorporar una Liquidación de Pago."
                    )

                documento = a_modelo(
                    expediente_id,
                    data,
                    fecha_carga,
                )
                session.add(documento)

                invalidar_modelo(
                    vigente,
                    fecha=fecha_carga,
                    motivo=MOTIVO_CARGA_OP,
                    usuario=USUARIO_CAMBIO_MATERIAL,
                )
                expediente.estado = (
                    EstadoExpediente.PENDIENTE_REVALIDACION.value
                )

                session.flush()
                resultado = a_schema(documento)
                session.commit()
                return resultado
            except Exception:
                session.rollback()
                raise
