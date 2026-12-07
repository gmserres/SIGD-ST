from sqlalchemy import func, select, text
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

    @staticmethod
    def _verificar_numero(session: Session, numero: str, expediente_id: str) -> None:
        if not numero:
            return
        if session.get_bind().dialect.name == "postgresql":
            # Todas las altas y ediciones comparten el bloqueo hasta commit o rollback.
            session.execute(text("SELECT pg_advisory_xact_lock(47303, 1)"))
            existente = func.btrim(func.regexp_replace(
                ExpedienteModel.numero_interno, "[[:space:]]+", " ", "g"
            ))
        else:
            existente = ExpedienteModel.numero_interno
        if session.scalar(select(ExpedienteModel.id).where(
            existente == numero, ExpedienteModel.id != expediente_id
        ).limit(1)):
            raise ValueError("El número interno ya está asignado a otro expediente.")

    def actualizar_numeros(self, expediente_id: str, interno: str, gdeba: str | None) -> Expediente:
        with self._session_factory.begin() as session:
            modelo = session.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id
            ).with_for_update())
            if modelo is None:
                raise KeyError(expediente_id)
            if modelo.estado != "BORRADOR":
                raise ValueError("Sólo se pueden editar los datos administrativos en BORRADOR.")
            if interno != modelo.numero_interno:
                self._verificar_numero(session, interno, expediente_id)
            modelo.numero_interno = interno
            modelo.numero_gdeba = gdeba
            return a_dominio(modelo)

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
                    self._verificar_numero(session, expediente.numero_interno, expediente.id)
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
                self._verificar_numero(session, expediente.numero_interno, expediente.id)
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
