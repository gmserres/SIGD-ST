from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.domain.expediente import Expediente
from app.infrastructure.database.mappers.expediente_mapper import (
    a_dominio,
    a_modelo,
    actualizar_modelo,
)
from app.infrastructure.database.models.expediente_model import (
    ExpedienteModel,
    expedientes_id_sequence,
)
from app.infrastructure.database.models.contratacion_model import ContratacionModel
from app.infrastructure.database.models.proveedor_model import ProveedorModel


class PostgresExpedienteRepository:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def siguiente_id(self) -> str:
        with self._session_factory() as session:
            numero = session.scalar(
                select(expedientes_id_sequence.next_value())
            )
            if numero is None:
                raise RuntimeError("No fue posible generar el ID del expediente.")
            return f"EXP-{numero:06d}"

    def guardar(self, expediente: Expediente) -> None:
        with self._session_factory() as session:
            try:
                modelo = session.scalar(
                    select(ExpedienteModel).where(
                        ExpedienteModel.id == expediente.id
                    ).with_for_update()
                )
                if modelo is None:
                    session.add(a_modelo(expediente))
                else:
                    from app.domain.finalizacion_expediente import (
                        ESTADOS_TERMINALES_ORDINARIOS,
                        ExpedienteTerminalError,
                    )
                    if modelo.estado in ESTADOS_TERMINALES_ORDINARIOS:
                        raise ExpedienteTerminalError(modelo.id, modelo.estado)
                    actualizar_modelo(modelo, expediente)
                session.commit()
            except Exception:
                session.rollback()
                raise

    def crear_contrataciones(self, expediente: Expediente, contrataciones: list, usuario_id: str) -> None:
        from datetime import UTC, datetime
        from uuid import uuid4
        with self._session_factory() as session:
            try:
                modelo = a_modelo(expediente)
                session.add(modelo)
                session.flush()
                for datos in contrataciones:
                    proveedor = session.get(ProveedorModel, datos.proveedor_id)
                    if proveedor is None or not proveedor.activo:
                        raise ValueError("Todos los proveedores de las contrataciones deben existir y estar activos.")
                    session.add(ContratacionModel(
                        id=str(uuid4()), expediente_id=expediente.id,
                        proveedor_id=proveedor.id_proveedor, proveedor_cuit=proveedor.cuit,
                        objeto=datos.objeto, importe_original=datos.importe_contratado,
                        importe_vigente=datos.importe_contratado, fecha=datos.fecha,
                        estado="VIGENTE", usuario_responsable=usuario_id, creada_en=datetime.now(UTC).replace(tzinfo=None),
                    ))
                session.commit()
            except Exception:
                session.rollback()
                raise

    def obtener_por_id(self, expediente_id: str) -> Expediente | None:
        with self._session_factory() as session:
            modelo = session.scalar(
                select(ExpedienteModel).where(
                    ExpedienteModel.id == expediente_id
                )
            )
            return a_dominio(modelo) if modelo is not None else None

    def listar(self) -> list[Expediente]:
        with self._session_factory() as session:
            modelos = session.scalars(
                select(ExpedienteModel).order_by(ExpedienteModel.secuencia)
            ).all()
            return [a_dominio(modelo) for modelo in modelos]
