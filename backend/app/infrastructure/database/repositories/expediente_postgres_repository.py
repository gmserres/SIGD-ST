import re
from uuid import UUID

from app.infrastructure.database.models.parametros_model import ParametrosInstitucionalesModel

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, sessionmaker

from app.domain.expediente import Expediente
from app.infrastructure.database.mappers.expediente_mapper import (
    a_dominio,
    a_modelo,
    actualizar_modelo,
)
from app.infrastructure.database.models.expediente_model import (
    ExpedienteEstablecimientoModel,
    ExpedienteModel,
    expedientes_id_sequence,
)
from app.infrastructure.database.establecimientos import establecimientos_activos
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel
from app.infrastructure.database.models.contratacion_model import ContratacionModel
from app.infrastructure.database.models.proveedor_model import ProveedorModel


def verificar_ejercicio_numero(numero: str, ejercicio: int | None) -> None:
    anio = re.search(r"/\s*([0-9]{4})$", numero)
    if ejercicio is not None and anio and int(anio[1]) != ejercicio:
        raise ValueError("El año del número manual no coincide con el ejercicio seleccionado.")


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

    def actualizar_numeros(self, expediente_id: str, interno: str, gdeba: str | None, *, ejercicio: int | None = None) -> Expediente:
        with self._session_factory.begin() as session:
            modelo = session.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id
            ).with_for_update())
            if modelo is None:
                raise KeyError(expediente_id)
            if modelo.estado != "BORRADOR":
                raise ValueError("Sólo se pueden editar los datos administrativos en BORRADOR.")
            if ejercicio is not None:
                modelo.ejercicio = ejercicio
            verificar_ejercicio_numero(interno, modelo.ejercicio)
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

    @staticmethod
    def _modelo_alta(session: Session, expediente: Expediente) -> ExpedienteModel:
        modelo = a_modelo(expediente)
        if modelo.ejercicio is None:
            parametros = session.get(ParametrosInstitucionalesModel, 1)
            if parametros is not None and isinstance(parametros.ejercicio, int):
                modelo.ejercicio = parametros.ejercicio
        verificar_ejercicio_numero(modelo.numero_interno, modelo.ejercicio)
        origen = None
        if expediente.solicitud_intervencion_id:
            try:
                solicitud_id = str(UUID(expediente.solicitud_intervencion_id))
            except ValueError:
                solicitud_id = None
            if solicitud_id:
                origen = session.get(SolicitudIntervencionModel, solicitud_id)
        origen_id = origen.establecimiento_id if origen else None
        ids = tuple(dict.fromkeys((origen_id,) + expediente.establecimiento_ids)) if origen_id else expediente.establecimiento_ids
        if ids:
            filas = establecimientos_activos(session, ids)
            modelo.establecimientos = [
                ExpedienteEstablecimientoModel(
                    establecimiento_id=fila.id, posicion=posicion,
                    nombre_abreviado=origen.establecimiento if fila.id == origen_id else fila.nombre_abreviado,
                )
                for posicion, fila in enumerate(filas)
            ]
            modelo.establecimiento = " / ".join(fila.nombre_abreviado for fila in modelo.establecimientos)
        return modelo

    def guardar(self, expediente: Expediente) -> Expediente | None:
        with self._session_factory() as session:
            try:
                modelo = session.scalar(
                    select(ExpedienteModel).where(
                        ExpedienteModel.id == expediente.id
                    ).with_for_update()
                )
                if modelo is None:
                    self._verificar_numero(session, expediente.numero_interno, expediente.id)
                    modelo = self._modelo_alta(session, expediente)
                    session.add(modelo)
                else:
                    from app.domain.finalizacion_expediente import (
                        ESTADOS_TERMINALES_ORDINARIOS,
                        ExpedienteTerminalError,
                    )
                    if modelo.estado in ESTADOS_TERMINALES_ORDINARIOS:
                        raise ExpedienteTerminalError(modelo.id, modelo.estado)
                    actualizar_modelo(modelo, expediente)
                resultado = a_dominio(modelo)
                session.commit()
                return resultado
            except Exception:
                session.rollback()
                raise

    def crear_contrataciones(self, expediente: Expediente, contrataciones: list, usuario_id: str) -> Expediente:
        from datetime import UTC, datetime
        from uuid import uuid4
        with self._session_factory() as session:
            try:
                self._verificar_numero(session, expediente.numero_interno, expediente.id)
                modelo = self._modelo_alta(session, expediente)
                session.add(modelo)
                session.flush()
                for datos in contrataciones:
                    proveedor = session.get(ProveedorModel, datos.proveedor_id, with_for_update=True)
                    if proveedor is None or not proveedor.activo:
                        raise ValueError("Todos los proveedores de las contrataciones deben existir y estar activos.")
                    session.add(ContratacionModel(
                        id=str(uuid4()), expediente_id=expediente.id,
                        proveedor_id=proveedor.id_proveedor, proveedor_cuit=proveedor.cuit,
                        proveedor_razon_social=proveedor.razon_social, ejercicio=datos.ejercicio or modelo.ejercicio,
                        objeto=datos.objeto, importe_original=datos.importe_contratado,
                        importe_vigente=datos.importe_contratado, fecha=datos.fecha,
                        estado="VIGENTE", usuario_responsable=usuario_id, creada_en=datetime.now(UTC).replace(tzinfo=None),
                    ))
                resultado = a_dominio(modelo)
                session.commit()
                return resultado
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
                select(ExpedienteModel).order_by(ExpedienteModel.creado.desc(), ExpedienteModel.secuencia.desc())
            ).all()
            return [a_dominio(modelo) for modelo in modelos]
