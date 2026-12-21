from collections.abc import Callable
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.domain.disposicion import Disposicion
from app.domain.estados import EstadoExpediente
from app.core.actor_context import obtener_actor_actual
from app.infrastructure.database.repositories.borrador_disposicion_postgres import seleccionar_borrador
from app.infrastructure.database.mappers.control_proveedor_op_mapper import (
    documento_id_a_secuencia,
)
from app.infrastructure.database.mappers.disposicion_mapper import (
    a_dominio as disposicion_a_dominio,
    a_modelo,
)
from app.infrastructure.database.mappers.expediente_mapper import a_dominio as expediente_a_dominio
from app.infrastructure.database.models.control_proveedor_op_model import (
    ControlProveedorOPModel,
)
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.contratacion_model import ContratacionModel
from app.infrastructure.database.models.seleccion_proveedor_model import (
    SeleccionProveedorModel,
)
from app.infrastructure.database.models.proveedor_model import ProveedorModel
from app.infrastructure.database.persistence.disposicion_conflicts import (
    traducir_integrity_error_disposicion,
    verificar_disposicion_duplicada,
)
from app.infrastructure.database.persistence.acumulado_contractual import bruto_op_validas_contratacion
from app.repositories.emitir_disposicion_persistence import (
    ContextoEmisionObsoletoError,
    EstadoExpedienteIncompatibleError,
    ExpedienteNoEncontradoAlEmitirError,
    ExcesoContractualAlEmitirError,
)


class PostgresEmitirDisposicionPersistence:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def emitir(
        self,
        disposicion: Disposicion,
        expediente_id: str,
        *,
        version_borrador: int | None = None,
        verificar_origen: Callable[[], object] | None = None,
        preparar_documento: Callable[[Disposicion], Disposicion] | None = None,
    ) -> Disposicion:
        with self._session_factory() as session:
            try:
                expediente = session.scalar(
                    select(ExpedienteModel)
                    .where(ExpedienteModel.id == expediente_id)
                    .with_for_update()
                )
                if expediente is None:
                    raise ExpedienteNoEncontradoAlEmitirError(expediente_id)
                if expediente.estado != EstadoExpediente.VALIDADO.value:
                    raise EstadoExpedienteIncompatibleError(
                        expediente_id, expediente.estado
                    )
                # Las altas, asociaciones y modificaciones económicas toman primero el mismo bloqueo.
                if expediente.tipo_tramite == "FONDO_COMPENSADOR":
                    self._verificar_saldos_contractuales(session, expediente_id)
                if disposicion.documento_op_id is None:
                    verificar_disposicion_duplicada(session, disposicion)
                    if preparar_documento is not None:
                        disposicion = preparar_documento(disposicion)
                    session.add(a_modelo(disposicion))
                    expediente.estado = EstadoExpediente.DISPOSICION_EMITIDA.value
                    session.flush()
                    actualizado = expediente_a_dominio(expediente)
                    session.commit()
                    return actualizado

                documento_secuencia = documento_id_a_secuencia(
                    disposicion.documento_op_id
                )
                seleccion = None
                contrato = None
                documento = session.scalar(
                    select(DocumentoModel)
                    .where(DocumentoModel.secuencia == documento_secuencia)
                    .with_for_update()
                )
                if (
                    documento is None
                    or documento.expediente_id != expediente_id
                    or documento.tipo.upper() != "OP"
                ):
                    raise ContextoEmisionObsoletoError(
                        "La Liquidación de Pago ya no corresponde al Expediente."
                    )
                if expediente.tipo_tramite == "FONDO_COMPENSADOR" and documento.contratacion_id is not None:
                    contrato = session.scalar(
                        select(ContratacionModel).where(
                            ContratacionModel.id == documento.contratacion_id,
                            ContratacionModel.id == disposicion.contratacion_id,
                            ContratacionModel.expediente_id == expediente_id,
                            ContratacionModel.estado == "VIGENTE",
                        ).with_for_update()
                    )
                    if (
                        contrato is None
                        or contrato.proveedor_id != disposicion.proveedor_definitivo_id
                        or documento.cuit_op != contrato.proveedor_cuit
                        or disposicion.proveedor_definitivo_cuit != contrato.proveedor_cuit
                        or documento.importe_bruto_op is None
                        or documento.importe_bruto_op <= 0
                    ):
                        raise ContextoEmisionObsoletoError(
                            "La Liquidación de Pago no cumple el vínculo, CUIT o importe vigente de su contratación."
                        )
                else:
                    seleccion = session.scalar(
                        select(SeleccionProveedorModel).where(
                            SeleccionProveedorModel.id_seleccion == disposicion.seleccion_proveedor_id
                        ).with_for_update()
                    )
                    if (
                        seleccion is None
                        or not seleccion.vigente
                        or seleccion.expediente_id != expediente_id
                        or str(seleccion.solicitud_intervencion_id) != str(expediente.solicitud_intervencion_id)
                        or str(seleccion.proveedor_id) != disposicion.proveedor_definitivo_id
                    ):
                        raise ContextoEmisionObsoletoError(
                            "La selección habilitante dejó de estar vigente."
                        )
                if (
                    documento.estado_op != "VIGENTE"
                    or not documento.liquidacion_original
                    or documento.numero_op != disposicion.numero_liquidacion
                    or documento.numero_op != disposicion.numero_op
                ):
                    raise ContextoEmisionObsoletoError(
                        "La identidad confirmada de la Liquidación de Pago cambió o dejó de estar vigente."
                    )

                control = session.scalar(
                    select(ControlProveedorOPModel)
                    .where(
                        ControlProveedorOPModel.documento_secuencia
                        == documento_secuencia
                    )
                    .order_by(ControlProveedorOPModel.secuencia.desc())
                    .limit(1)
                    .with_for_update()
                )
                if (
                    control is None
                    or str(control.id_control)
                    != disposicion.control_proveedor_op_id
                    or control.expediente_id != expediente_id
                    or control.estado != "COINCIDE"
                    or control.cuit_detectado
                    != disposicion.proveedor_definitivo_cuit
                ):
                    raise ContextoEmisionObsoletoError(
                        "El control habilitante dejó de ser autoritativo."
                    )

                contratos_existentes = session.scalar(
                    select(ContratacionModel.id).where(
                        ContratacionModel.expediente_id == expediente_id,
                    ).limit(1)
                )
                if contratos_existentes:
                    contratacion = session.scalar(
                        select(ContratacionModel).where(
                            ContratacionModel.id == documento.contratacion_id,
                            ContratacionModel.expediente_id == expediente_id,
                            ContratacionModel.estado == "VIGENTE",
                        ).with_for_update()
                    )
                    proveedor_contratado = (
                        session.scalar(
                            select(ProveedorModel).where(
                                ProveedorModel.id_proveedor == contratacion.proveedor_id
                            ).with_for_update()
                        )
                        if contratacion is not None else None
                    )
                    if (
                        contratacion is None
                        or documento.estado_op != "VIGENTE"
                        or not documento.numero_op
                        or documento.importe_bruto_op is None
                        or documento.cuit_op != contratacion.proveedor_cuit
                        or documento.importe_bruto_op <= 0
                        or control.cuit_detectado != contratacion.proveedor_cuit
                        or control.contratacion_id != contratacion.id
                        or control.seleccion_proveedor_id is not None
                        or proveedor_contratado is None
                        or not proveedor_contratado.activo
                    ):
                        raise ContextoEmisionObsoletaError(
                            "La Liquidación de Pago no cumple la asociación y validación económica de su contratación."
                        )

                else:
                    if (
                        str(control.solicitud_intervencion_id)
                        != str(expediente.solicitud_intervencion_id)
                        or str(control.seleccion_proveedor_id)
                        != str(disposicion.seleccion_proveedor_id)
                        or control.razon_social_detectada
                        != disposicion.proveedor_definitivo_razon_social
                    ):
                        raise ContextoEmisionObsoletoError(
                            "El control de proveedor no corresponde a la selección vigente."
                        )

                verificar_disposicion_duplicada(session, disposicion)
                if version_borrador is not None:
                    borrador = session.scalar(
                        seleccionar_borrador(expediente_id, documento_secuencia).with_for_update()
                    )
                    if borrador is None or borrador.version != version_borrador or borrador.estado != "BORRADOR_PLANTILLA":
                        raise ContextoEmisionObsoletoError("El borrador cambió antes de emitir. Volvé a revisarlo.")
                    if verificar_origen is not None:
                        verificar_origen()
                    actor_id = getattr(obtener_actor_actual(), "id", None)
                    if not actor_id:
                        raise ContextoEmisionObsoletoError("La emisión requiere un usuario autenticado.")
                    borrador.estado = "EMITIDO"
                    borrador.version += 1
                    borrador.actualizado = datetime.now(timezone.utc)
                    borrador.actualizado_por = actor_id
                if disposicion.contexto_uc is not None:
                    if documento is None or documento.contexto_uc != disposicion.contexto_uc:
                        raise ContextoEmisionObsoletoError("La configuración UC de la Liquidación de Pago cambió antes de emitir.")
                    documento.ejercicio_imputacion = disposicion.ejercicio_imputacion
                if preparar_documento is not None:
                    disposicion = preparar_documento(disposicion)
                modelo = a_modelo(disposicion)
                session.add(modelo)
                session.flush()
                guardada = disposicion_a_dominio(modelo)
                session.commit()
                return guardada
            except IntegrityError as exc:
                session.rollback()
                error_traducido = traducir_integrity_error_disposicion(
                    exc, disposicion
                )
                if error_traducido is not None:
                    raise error_traducido from exc
                raise
            except Exception:
                session.rollback()
                raise

    @staticmethod
    def _verificar_saldos_contractuales(session: Session, expediente_id: str) -> None:
        acumulado = bruto_op_validas_contratacion(ContratacionModel.id).scalar_subquery()
        contratos = session.execute(
            select(ContratacionModel, acumulado.label("acumulado"))
            .where(
                ContratacionModel.expediente_id == expediente_id,
                ContratacionModel.estado == "VIGENTE",
            )
            .order_by(ContratacionModel.id)
            .with_for_update(of=ContratacionModel)
        )
        for contrato, total in contratos:
            if total > contrato.importe_vigente:
                raise ExcesoContractualAlEmitirError(
                    contrato.id, contrato.objeto, contrato.importe_vigente, total,
                )
