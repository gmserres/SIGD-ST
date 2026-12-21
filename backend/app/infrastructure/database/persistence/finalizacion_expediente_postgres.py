from datetime import date, datetime
from decimal import Decimal
import json
from uuid import uuid4
from datetime import timezone

from sqlalchemy import select
from sqlalchemy import func
from sqlalchemy.orm import Session, sessionmaker

from app.domain.estados import EstadoExpediente
from app.domain.expediente import Expediente
from app.domain.finalizacion_expediente import (
    EstadoHabilitacionCierre,
    EstadoHabilitacionDesistimiento,
)
from app.infrastructure.database.mappers.expediente_mapper import a_dominio
from app.infrastructure.database.models.disposicion_model import DisposicionModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.contratacion_model import ContratacionModel
from app.infrastructure.database.models.historial_expediente_model import (
    HistorialExpedienteModel,
)
from app.infrastructure.database.models.validacion_administrativa_model import (
    ValidacionAdministrativaModel,
)
from app.core.actor_context import registrar_evento_historial_transaccional
from app.schemas.historial import HistorialRead
from app.repositories.finalizacion_expediente_persistence import (
    FechaCierreAnteriorAFormalizacionError,
    FechaDesistimientoAnteriorACreacionError,
    FinalizacionExpedienteError,
)
from app.schemas.finalizacion_expediente import (
    ContratacionPendienteCierreRead,
    HabilitacionCierreRead,
    HabilitacionDesistimientoRead,
    OPPendienteCierreRead,
)


ESTADOS_DESISTIBLES = frozenset({
    EstadoExpediente.BORRADOR.value,
    EstadoExpediente.DOCUMENTACION_EN_CARGA.value,
    EstadoExpediente.PENDIENTE_VALIDACION.value,
    EstadoExpediente.PENDIENTE_REVALIDACION.value,
    EstadoExpediente.VALIDADO.value,
})


class PostgresFinalizacionExpedientePersistence:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def habilitacion_cierre(self, expediente_id: str) -> HabilitacionCierreRead:
        with self._session_factory() as session:
            expediente = session.scalar(
                select(ExpedienteModel).where(ExpedienteModel.id == expediente_id)
            )
            if expediente is None:
                raise KeyError(expediente_id)
            if expediente.estado == EstadoExpediente.CERRADO.value:
                requisitos = self._evaluar_cierre(
                    session, expediente, permitir_cerrado=True
                )
                return requisitos.model_copy(update={
                    "estado": EstadoHabilitacionCierre.YA_CERRADO,
                    "habilitado": False,
                    "cierre_regular": requisitos.habilitado,
                    "mensaje": (
                        "El Expediente está cerrado y cumple los requisitos de cierre."
                        if requisitos.habilitado
                        else "El cierre registrado no cumple los requisitos económicos o administrativos; no debe archivarse. "
                        + requisitos.mensaje
                    ),
                    "proxima_accion": (
                        "Continuar con el archivo institucional."
                        if requisitos.habilitado
                        else "Solicitar una reapertura controlada y conservar el cierre en el historial."
                    ),
                })
            return self._evaluar_cierre(session, expediente)

    def evaluar_requisitos_cierre_en_sesion(
        self, session: Session, expediente: ExpedienteModel
    ) -> HabilitacionCierreRead:
        """Evalúa requisitos del cierre dentro de la transacción que archiva."""
        return self._evaluar_cierre(
            session, expediente, permitir_cerrado=True
        )

    def habilitacion_desistimiento(
        self, expediente_id: str
    ) -> HabilitacionDesistimientoRead:
        with self._session_factory() as session:
            expediente = session.scalar(
                select(ExpedienteModel).where(ExpedienteModel.id == expediente_id)
            )
            if expediente is None:
                raise KeyError(expediente_id)
            return self._evaluar_desistimiento(session, expediente)

    def cerrar(
        self,
        expediente_id: str,
        fecha: date,
        usuario: str,
        registrado_en: datetime,
    ) -> Expediente:
        with self._session_factory() as session:
            try:
                expediente = self._bloquear(session, expediente_id)
                habilitacion = self._evaluar_cierre(session, expediente)
                if not habilitacion.habilitado:
                    raise FinalizacionExpedienteError(habilitacion.mensaje)
                formalizaciones = session.scalars(
                    select(DisposicionModel.fecha_formalizacion).where(
                        DisposicionModel.expediente_id == expediente_id,
                        DisposicionModel.fecha_formalizacion.is_not(None),
                    )
                ).all()
                ultima = max(formalizaciones)
                if fecha < ultima:
                    raise FechaCierreAnteriorAFormalizacionError(
                        "La fecha de cierre no puede ser anterior a la última formalización."
                    )
                expediente.estado = EstadoExpediente.CERRADO.value
                expediente.fecha_cierre = fecha
                expediente.usuario_registro_cierre = usuario
                expediente.registrado_cierre_en = registrado_en
                session.flush()
                resultado = a_dominio(expediente)
                session.commit()
                return resultado
            except Exception:
                session.rollback()
                raise

    def desistir(
        self,
        expediente_id: str,
        fecha: date,
        motivo: str,
        usuario: str,
        registrado_en: datetime,
    ) -> Expediente:
        with self._session_factory() as session:
            try:
                expediente = self._bloquear(session, expediente_id)
                habilitacion = self._evaluar_desistimiento(session, expediente)
                if not habilitacion.habilitado:
                    raise FinalizacionExpedienteError(habilitacion.mensaje)
                if fecha < expediente.creado.date():
                    raise FechaDesistimientoAnteriorACreacionError(
                        "La fecha de desistimiento no puede ser anterior a la creación del Expediente."
                    )
                expediente.estado = EstadoExpediente.DESISTIDO.value
                expediente.fecha_desistimiento = fecha
                expediente.usuario_registro_desistimiento = usuario
                expediente.registrado_desistimiento_en = registrado_en
                expediente.motivo_desistimiento = motivo
                session.flush()
                resultado = a_dominio(expediente)
                session.commit()
                return resultado
            except Exception:
                session.rollback()
                raise

    def reabrir(
        self,
        expediente_id: str,
        motivo: str,
        usuario_id: str,
        usuario: str,
        registrado_en: datetime,
    ) -> Expediente:
        with self._session_factory() as session:
            try:
                expediente = self._bloquear(session, expediente_id)
                if expediente.estado == EstadoExpediente.ARCHIVADO.value:
                    raise FinalizacionExpedienteError(
                        "No se permite reabrir un expediente archivado."
                    )
                if expediente.estado != EstadoExpediente.CERRADO.value:
                    raise FinalizacionExpedienteError(
                        "La reapertura sólo está permitida para expedientes cerrados."
                    )
                if not expediente.fecha_cierre:
                    raise FinalizacionExpedienteError(
                        "El cierre carece de fecha y no puede reabrirse sin regularización."
                    )

                cierre_anterior = session.scalar(
                    select(HistorialExpedienteModel)
                    .where(
                        HistorialExpedienteModel.expediente_id == expediente_id,
                        HistorialExpedienteModel.accion == "EXPEDIENTE_CERRADO",
                        HistorialExpedienteModel.fecha_administrativa
                        == expediente.fecha_cierre,
                    )
                    .order_by(
                        HistorialExpedienteModel.registrado_en.desc(),
                        HistorialExpedienteModel.id.desc(),
                    )
                    .limit(1)
                )
                validacion = session.scalar(
                    select(ValidacionAdministrativaModel)
                    .where(
                        ValidacionAdministrativaModel.expediente_id == expediente_id
                    )
                    .order_by(
                        ValidacionAdministrativaModel.fecha_validacion.desc(),
                        ValidacionAdministrativaModel.id.desc(),
                    )
                    .limit(1)
                )
                if validacion is None:
                    estado_retorno = EstadoExpediente.PENDIENTE_VALIDACION.value
                elif (
                    validacion.fecha_invalidacion is None
                    and validacion.resultado in {"VALIDADA", "VALIDADA_CON_OBSERVACIONES"}
                    and validacion.estado_expediente == EstadoExpediente.VALIDADO.value
                ):
                    estado_retorno = EstadoExpediente.VALIDADO.value
                else:
                    estado_retorno = EstadoExpediente.PENDIENTE_REVALIDACION.value

                detalle = json.dumps(
                    {
                        "estado_retorno": estado_retorno,
                        "cierre_anterior": {
                            "evento_historial_id": (
                                cierre_anterior.id if cierre_anterior else None
                            ),
                            "fecha": expediente.fecha_cierre.isoformat(),
                            "usuario": expediente.usuario_registro_cierre,
                            "registrado_en": (
                                expediente.registrado_cierre_en.isoformat()
                                if expediente.registrado_cierre_en else None
                            ),
                        },
                    },
                    ensure_ascii=False,
                    sort_keys=True,
                )
                expediente.estado = estado_retorno
                expediente.fecha_cierre = None
                expediente.usuario_registro_cierre = None
                expediente.registrado_cierre_en = None

                evento = HistorialRead(
                    id=str(uuid4()),
                    expediente_id=expediente_id,
                    accion="EXPEDIENTE_REABIERTO",
                    usuario=usuario,
                    usuario_id=usuario_id,
                    fecha=datetime.now(timezone.utc).replace(tzinfo=None),
                    fecha_administrativa=registrado_en.date(),
                    entidad_tipo="EXPEDIENTE",
                    entidad_id=expediente_id,
                    motivo=motivo,
                    detalle=detalle,
                )
                session.info["sigdst_reapertura_explicita"] = expediente_id
                session.add(HistorialExpedienteModel(
                    id=evento.id,
                    expediente_id=evento.expediente_id,
                    accion=evento.accion,
                    usuario=evento.usuario,
                    usuario_id=evento.usuario_id,
                    registrado_en=evento.fecha,
                    fecha_administrativa=evento.fecha_administrativa,
                    entidad_tipo=evento.entidad_tipo,
                    entidad_id=evento.entidad_id,
                    motivo=evento.motivo,
                    detalle=evento.detalle,
                ))
                session.flush()
                resultado = a_dominio(expediente)
                session.commit()
                registrar_evento_historial_transaccional(evento)
                return resultado
            except Exception:
                session.rollback()
                raise

    @staticmethod
    def _bloquear(session: Session, expediente_id: str) -> ExpedienteModel:
        expediente = session.scalar(
            select(ExpedienteModel)
            .where(ExpedienteModel.id == expediente_id)
            .with_for_update()
        )
        if expediente is None:
            raise KeyError(expediente_id)
        return expediente

    @staticmethod
    def _ops(session: Session, expediente_id: str) -> list[DocumentoModel]:
        return list(session.scalars(
            select(DocumentoModel)
            .where(
                DocumentoModel.expediente_id == expediente_id,
                DocumentoModel.tipo == "OP",
                DocumentoModel.estado_op.in_(("VIGENTE", "PENDIENTE_IDENTIFICACION")),
            )
            .order_by(DocumentoModel.secuencia)
        ).all())

    def _evaluar_cierre(
        self,
        session: Session,
        expediente: ExpedienteModel,
        *,
        permitir_cerrado: bool = False,
    ) -> HabilitacionCierreRead:
        ops = self._ops(session, expediente.id)
        contratos = list(session.scalars(select(ContratacionModel).where(
            ContratacionModel.expediente_id == expediente.id,
        )).all())
        contratos_vigentes = [c for c in contratos if c.estado == "VIGENTE"]
        total_contratado = sum((c.importe_vigente for c in contratos_vigentes), Decimal("0"))
        importe_ops = sum((
            op.importe_bruto_op or Decimal("0")
            for op in ops
            if op.estado_op == "VIGENTE" and op.numero_op and op.contratacion_id
        ), Decimal("0"))
        disposiciones = list(session.scalars(
            select(DisposicionModel).where(
                DisposicionModel.expediente_id == expediente.id,
                DisposicionModel.documento_op_secuencia.is_not(None),
            )
        ).all())
        por_op = {d.documento_op_secuencia: d for d in disposiciones}
        pendientes: list[OPPendienteCierreRead] = []
        for op in ops:
            if not op.numero_op:
                pendientes.append(OPPendienteCierreRead(
                    documento_op_id=op.id,
                    nombre_archivo=op.nombre_archivo,
                    causa="OP_SIN_IDENTIFICAR",
                ))
                continue
            disposicion = por_op.get(op.secuencia)
            if disposicion is None:
                pendientes.append(OPPendienteCierreRead(
                    documento_op_id=op.id,
                    nombre_archivo=op.nombre_archivo,
                    causa="SIN_DISPOSICION",
                ))
            elif disposicion.fecha_formalizacion is None:
                pendientes.append(OPPendienteCierreRead(
                    documento_op_id=op.id,
                    nombre_archivo=op.nombre_archivo,
                    causa="DISPOSICION_SIN_FORMALIZAR",
                ))
        formalizadas = sum(d.fecha_formalizacion is not None for d in disposiciones)
        secuencias_formalizadas = {d.documento_op_secuencia for d in disposiciones if d.fecha_formalizacion is not None}
        importe_formalizado = sum(
            (
                op.importe_bruto_op or Decimal("0")
                for op in ops
                if op.secuencia in secuencias_formalizadas
                and op.estado_op == "VIGENTE"
                and op.numero_op
            ),
            Decimal("0"),
        )
        base = dict(
            cantidad_op=len(ops),
            disposiciones_emitidas=len(disposiciones),
            disposiciones_formalizadas=formalizadas,
            op_pendientes=pendientes,
            importe_contratado=total_contratado,
            importe_op_validas=importe_ops,
            importe_op_formalizadas=importe_formalizado,
            saldo_pendiente=total_contratado - importe_ops,
        )
        acumulados_por_contratacion: dict[str, Decimal] = {
            contrato.id: Decimal("0") for contrato in contratos_vigentes
        }
        if (
            expediente.estado == EstadoExpediente.CERRADO.value
            and not permitir_cerrado
        ):
            return HabilitacionCierreRead(estado="YA_CERRADO", habilitado=False, mensaje="El Expediente ya está cerrado.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado == EstadoExpediente.DESISTIDO.value:
            return HabilitacionCierreRead(estado="YA_DESISTIDO", habilitado=False, mensaje="El Expediente fue desistido.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado == EstadoExpediente.ARCHIVADO.value:
            return HabilitacionCierreRead(estado="ARCHIVADO", habilitado=False, mensaje="El Expediente está archivado.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado != EstadoExpediente.VALIDADO.value and not (
            permitir_cerrado
            and expediente.estado == EstadoExpediente.CERRADO.value
        ):
            return HabilitacionCierreRead(estado="ESTADO_NO_APTO", habilitado=False, mensaje="El Expediente debe estar VALIDADO para cerrarse.", proxima_accion="Completar el circuito administrativo.", **base)
        if (
            expediente.tipo_tramite == "FONDO_COMPENSADOR"
            and ops
            and not contratos_vigentes
        ):
            return HabilitacionCierreRead(
                estado="ECONOMIA_INCONSISTENTE",
                habilitado=False,
                mensaje=(
                    "El Expediente de Fondo Compensador no tiene contrataciones vigentes; "
                    "no puede determinarse la completitud económica sin contratos registrados."
                ),
                proxima_accion="Registrar o regularizar las contrataciones con trazabilidad; no inferir importes desde las Liquidaciones de Pago.",
                **base,
            )
        if contratos:
            contratos_por_id = {c.id: c for c in contratos_vigentes}
            for op in ops:
                if op.estado_op == "VIGENTE" and op.numero_op and op.contratacion_id:
                    if op.contratacion_id in acumulados_por_contratacion:
                        acumulados_por_contratacion[op.contratacion_id] += (
                            op.importe_bruto_op or Decimal("0")
                        )
            if any(
                op.contratacion_id not in contratos_por_id
                or op.estado_op != "VIGENTE"
                or not op.numero_op
                or op.importe_bruto_op is None
                or op.importe_bruto_op <= 0
                or op.cuit_op != contratos_por_id[op.contratacion_id].proveedor_cuit
                for op in ops
            ) or importe_ops > total_contratado or any(
                importe > contratos_por_id[contratacion_id].importe_vigente
                for contratacion_id, importe in acumulados_por_contratacion.items()
                if contratacion_id in contratos_por_id
            ):
                return HabilitacionCierreRead(
                    estado="ECONOMIA_INCONSISTENTE", habilitado=False,
                    mensaje="Las Liquidaciones de Pago no superan los controles de identificación y economía contractual.",
                    proxima_accion="Identificar el número de cada Liquidación de Pago y corregir asociación, CUIT o importe.", **base,
                )
        contrataciones_pendientes = [
            ContratacionPendienteCierreRead(
                contratacion_id=contrato.id,
                importe_vigente=contrato.importe_vigente,
                importe_op_validas=acumulados_por_contratacion.get(
                    contrato.id, Decimal("0")
                ),
                saldo_pendiente=(
                    contrato.importe_vigente
                    - acumulados_por_contratacion.get(contrato.id, Decimal("0"))
                ),
                porcentaje_ejecucion=(
                    Decimal("100")
                    if contrato.importe_vigente == 0
                    else Decimal("100")
                    * acumulados_por_contratacion.get(contrato.id, Decimal("0"))
                    / contrato.importe_vigente
                ),
            )
            for contrato in contratos_vigentes
            if contrato.importe_vigente
            > acumulados_por_contratacion.get(contrato.id, Decimal("0"))
        ]
        base["contrataciones_pendientes"] = contrataciones_pendientes
        if any(p.causa == "OP_SIN_IDENTIFICAR" for p in pendientes):
            return HabilitacionCierreRead(estado="ECONOMIA_INCONSISTENTE", habilitado=False, mensaje="Hay Liquidaciones de Pago sin número identificado.", proxima_accion="Regularizar la identificación de cada Liquidación de Pago.", **base)
        if not ops:
            return HabilitacionCierreRead(estado="SIN_OP", habilitado=False, mensaje="El Expediente no tiene Liquidaciones de Pago.", proxima_accion="Evaluar el desistimiento si la intervención no se ejecutará.", **base)
        if any(p.causa == "SIN_DISPOSICION" for p in pendientes):
            return HabilitacionCierreRead(estado="OP_SIN_DISPOSICION", habilitado=False, mensaje="Hay Liquidaciones de Pago sin disposición emitida.", proxima_accion="Emitir las Disposiciones pendientes.", **base)
        if pendientes:
            return HabilitacionCierreRead(estado="DISPOSICION_SIN_FORMALIZAR", habilitado=False, mensaje="Existen Disposiciones pendientes de formalización.", proxima_accion="Formalizar las Disposiciones pendientes.", **base)
        if contrataciones_pendientes:
            return HabilitacionCierreRead(
                estado="SALDO_CONTRACTUAL_PENDIENTE",
                habilitado=False,
                mensaje="Todas las Liquidaciones de Pago incorporadas tienen una disposición formalizada, pero quedan contrataciones vigentes con saldo pendiente.",
                proxima_accion="Incorporar las siguientes Liquidaciones de Pago hasta completar cada contratación vigente.",
                **base,
            )
        return HabilitacionCierreRead(estado="HABILITADO", habilitado=True, cierre_regular=True, mensaje="Todas las contrataciones vigentes están ejecutadas y todas las Liquidaciones de Pago tienen una disposición formalizada.", proxima_accion="Confirmar el cierre administrativo del Expediente.", **base)

    def _evaluar_desistimiento(
        self, session: Session, expediente: ExpedienteModel
    ) -> HabilitacionDesistimientoRead:
        cantidad_op = len(self._ops(session, expediente.id))
        base = {"cantidad_op": cantidad_op}
        if expediente.estado == EstadoExpediente.DESISTIDO.value:
            return HabilitacionDesistimientoRead(estado="YA_DESISTIDO", habilitado=False, mensaje="El Expediente ya fue desistido.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado == EstadoExpediente.CERRADO.value:
            return HabilitacionDesistimientoRead(estado="YA_CERRADO", habilitado=False, mensaje="El Expediente ya está cerrado.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado == EstadoExpediente.ARCHIVADO.value:
            return HabilitacionDesistimientoRead(estado="ARCHIVADO", habilitado=False, mensaje="El Expediente está archivado.", proxima_accion="Consultar la documentación histórica.", **base)
        if expediente.estado not in ESTADOS_DESISTIBLES:
            return HabilitacionDesistimientoRead(estado="ESTADO_NO_APTO", habilitado=False, mensaje="El estado del Expediente no permite desistimiento.", proxima_accion="Revisar el estado administrativo.", **base)
        if cantidad_op:
            return HabilitacionDesistimientoRead(estado="TIENE_OP", habilitado=False, mensaje="Un expediente con Liquidaciones de Pago no puede desistirse.", proxima_accion="Completar el circuito ordinario.", **base)
        return HabilitacionDesistimientoRead(estado="HABILITADO", habilitado=True, mensaje="El Expediente no tiene Liquidaciones de Pago y puede desistirse.", proxima_accion="Registrar fecha y motivo del desistimiento.", **base)
