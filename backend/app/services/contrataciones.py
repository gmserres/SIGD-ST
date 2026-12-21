from datetime import UTC, date, datetime
from decimal import Decimal
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session, sessionmaker

from app.infrastructure.database.persistence.acumulado_contractual import bruto_op_validas_contratacion
from app.domain.finalizacion_expediente import ESTADOS_TERMINALES_ORDINARIOS, ExpedienteTerminalError
from app.domain.liquidacion_pago import normalizar_liquidacion
from app.infrastructure.database.models.decision_administrativa_model import DecisionAdministrativaModel
from app.domain.proveedor import normalizar_cuit
from app.infrastructure.database.models.contratacion_model import (
    ContratacionModel, IdentificacionOPModel, ModificacionContractualModel,
)
from app.infrastructure.database.models.disposicion_model import DisposicionModel
from app.infrastructure.database.models.configuracion_uc_model import ConfiguracionUCModel
from app.infrastructure.database.models.parametros_model import ParametrosInstitucionalesModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.proveedor_model import ProveedorModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.infrastructure.database.mappers.documento_mapper import a_schema as documento_a_schema
from app.schemas.auth import UsuarioRead
from app.schemas.contratacion import (
    ContratacionCreate, ContratacionRead, EconomiaExpedienteRead,
    IdentificacionOPCreate, ModificacionContractualCreate, ModificacionContractualRead,
    ProveedorContratadoOPRead,
)
from app.schemas.analisis_op import AnalisisOPRead
from app.schemas.documento import DocumentoRead


class ContratacionConflictoError(ValueError):
    pass


class ContratacionesService:
    def __init__(self, factory: sessionmaker[Session]):
        self._factory = factory

    @staticmethod
    def _to_read(session: Session, model: ContratacionModel) -> ContratacionRead:
        bruto = session.scalar(bruto_op_validas_contratacion(model.id))
        bruto = Decimal(bruto)
        formalizado = session.scalar(
            select(func.coalesce(func.sum(DocumentoModel.importe_bruto_op), 0))
            .join(DisposicionModel, DisposicionModel.documento_op_secuencia == DocumentoModel.secuencia)
            .where(
                DocumentoModel.contratacion_id == model.id,
                DocumentoModel.tipo == "OP",
                DocumentoModel.estado_op == "VIGENTE",
                DocumentoModel.numero_op.is_not(None),
                DocumentoModel.importe_bruto_op.is_not(None),
                DisposicionModel.fecha_formalizacion.is_not(None),
            )
        ) or Decimal("0")
        formalizado = Decimal(formalizado)
        saldo = model.importe_vigente - bruto
        porcentaje = (bruto * Decimal("100") / model.importe_vigente) if model.importe_vigente else Decimal("0")
        return ContratacionRead(
            id=model.id, expediente_id=model.expediente_id, proveedor_id=model.proveedor_id, ejercicio=model.ejercicio,
            proveedor_cuit=model.proveedor_cuit,
            proveedor_razon_social=model.proveedor_razon_social or "Razón social histórica no registrada",
            objeto=model.objeto, importe_original=model.importe_original,
            importe_vigente=model.importe_vigente, importe_op_validas=bruto,
            importe_op_formalizadas=formalizado,
            saldo_pendiente=saldo, porcentaje_ejecucion=porcentaje,
            fecha=model.fecha, estado=model.estado, usuario_responsable=model.usuario_responsable,
            creada_en=model.creada_en,
        )

    def listar(self, expediente_id: str) -> list[ContratacionRead]:
        with self._factory() as session:
            models = session.scalars(select(ContratacionModel).where(
                ContratacionModel.expediente_id == expediente_id
            ).order_by(ContratacionModel.creada_en)).all()
            return [self._to_read(session, m) for m in models]

    def proveedor_contratacion_op(
        self, expediente_id: str, contratacion_id: str
    ) -> ProveedorContratadoOPRead | None:
        """Devuelve el proveedor contractual asociado a una OP, sin sustituirlo por uno global."""
        with self._factory() as session:
            contrato = session.scalar(select(ContratacionModel).where(
                ContratacionModel.id == contratacion_id,
                ContratacionModel.expediente_id == expediente_id,
            ))
            if contrato is None:
                return None
            proveedor = session.get(ProveedorModel, contrato.proveedor_id)
            if proveedor is None:
                return None
            return ProveedorContratadoOPRead(
                contratacion_id=contrato.id,
                expediente_id=contrato.expediente_id,
                proveedor_id=contrato.proveedor_id,
                proveedor_cuit=contrato.proveedor_cuit,
                proveedor_razon_social=contrato.proveedor_razon_social or "Razón social histórica no registrada",
                proveedor_activo=proveedor.activo,
                estado_contratacion=contrato.estado,
            )

    def contexto_normativo_op(self, expediente_id, documento_id, contratacion_id):
        with self._factory() as session:
            contrato = session.get(ContratacionModel, contratacion_id)
            documento = session.get(DocumentoModel, int(documento_id.removeprefix("DOC-")))
            if contrato is None or documento is None or contrato.expediente_id != expediente_id:
                raise ContratacionConflictoError("La Liquidación de Pago no tiene una contratación aplicable.")
            return contrato.importe_vigente, contrato.encuadre_uc, documento.contexto_uc, documento.ejercicio_imputacion

    def objeto_contratacion(self, expediente_id: str, contratacion_id: str) -> str | None:
        with self._factory() as session:
            return session.scalar(select(ContratacionModel.objeto).where(
                ContratacionModel.id == contratacion_id,
                ContratacionModel.expediente_id == expediente_id,
                ContratacionModel.estado == "VIGENTE",
            ))

    def historial(self, contratacion_id: str) -> list[ModificacionContractualRead]:
        with self._factory() as session:
            if session.get(ContratacionModel, contratacion_id) is None:
                raise KeyError(contratacion_id)
            cambios = session.scalars(select(ModificacionContractualModel).where(
                ModificacionContractualModel.contratacion_id == contratacion_id,
            ).order_by(ModificacionContractualModel.fecha_hora, ModificacionContractualModel.id)).all()
            return [ModificacionContractualRead(
                id=c.id, contratacion_id=c.contratacion_id,
                importe_anterior=c.importe_anterior, importe_nuevo=c.importe_nuevo,
                motivo=c.motivo, fecha_hora=c.fecha_hora, usuario_id=c.usuario_id,
                usuario=(session.get(UsuarioModel, c.usuario_id).nombre
                         if session.get(UsuarioModel, c.usuario_id) else None),
            ) for c in cambios]

    def economia_expediente(self, expediente_id: str) -> EconomiaExpedienteRead:
        with self._factory() as session:
            contratos = session.scalars(select(ContratacionModel).where(
                ContratacionModel.expediente_id == expediente_id,
            )).all()
            vigentes = [c for c in contratos if c.estado == "VIGENTE"]
            total = sum((c.importe_vigente for c in vigentes), Decimal("0"))
            acumulado = session.scalar(select(func.coalesce(func.sum(DocumentoModel.importe_bruto_op), 0)).where(
                DocumentoModel.expediente_id == expediente_id, DocumentoModel.tipo == "OP",
                DocumentoModel.estado_op == "VIGENTE", DocumentoModel.numero_op.is_not(None),
                DocumentoModel.contratacion_id.is_not(None),
            )) or Decimal("0")
            formalizado = session.scalar(
                select(func.coalesce(func.sum(DocumentoModel.importe_bruto_op), 0))
                .join(DisposicionModel, DisposicionModel.documento_op_secuencia == DocumentoModel.secuencia)
                .where(
                    DocumentoModel.expediente_id == expediente_id,
                    DocumentoModel.tipo == "OP",
                    DocumentoModel.estado_op == "VIGENTE",
                    DocumentoModel.numero_op.is_not(None),
                    DocumentoModel.importe_bruto_op.is_not(None),
                    DisposicionModel.fecha_formalizacion.is_not(None),
                )
            ) or Decimal("0")
            return EconomiaExpedienteRead(
                importe_contratado=total,
                importe_op_validas=Decimal(acumulado),
                importe_op_formalizadas=Decimal(formalizado),
                saldo_pendiente=total - Decimal(acumulado),
                tiene_contrataciones_registradas=bool(contratos),
            )

    def diagnosticar_analisis_op(
        self, expediente_id: str, documento_id: str, analisis: AnalisisOPRead
    ) -> tuple[list[str], list[str]]:
        """Evalúa bloqueos económicos sin persistir ni sustituir las validaciones de escritura."""
        try:
            secuencia = int(documento_id.removeprefix("DOC-"))
        except ValueError:
            return (["La Liquidación de Pago no tiene una identificación interna válida."], [])
        bloqueos: list[str] = []
        advertencias: list[str] = []
        with self._factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id,
            ))
            documento = session.scalar(select(DocumentoModel).where(
                DocumentoModel.secuencia == secuencia,
                DocumentoModel.expediente_id == expediente_id,
                DocumentoModel.tipo == "OP",
            ))
            if expediente is None or documento is None:
                return (["No se encontró el expediente o la Liquidación de Pago analizada."], [])
            if not documento.liquidacion_original:
                try:
                    _, fondo = self._ambito_liquidacion(session, expediente)
                    self._validar_circuito_liquidacion(expediente, fondo)
                except ContratacionConflictoError as error:
                    return ([str(error)], [])
            if expediente.tipo_tramite != "FONDO_COMPENSADOR":
                return ([], [])
            if documento.estado_op == "INVALIDADA":
                bloqueos.append("La Liquidación de Pago está invalidada y no puede continuar.")
            if documento.estado_op == "PENDIENTE_IDENTIFICACION":
                bloqueos.append(
                    "La Liquidación de Pago está pendiente de regularización explícita de su número desde el documento original."
                )
            numero = (documento.numero_op if documento.liquidacion_original else
                      normalizar_liquidacion(getattr(analisis, "liquidacion", None)))
            if not numero:
                bloqueos.append("La Liquidación de Pago no tiene número confiable; debe regularizarse desde el documento original.")
            else:
                duplicada = self._duplicada_liquidacion(session, expediente, documento, numero)
                if duplicada:
                    bloqueos.append(duplicada)
            importe = getattr(analisis, "importe_bruto", None)
            cuit_raw = getattr(analisis, "cuit", None)
            cuit = None
            if importe is None or importe <= 0:
                bloqueos.append("El importe bruto de la liquidación no es válido.")
            if not cuit_raw:
                bloqueos.append("No se identificó un CUIT válido en la liquidación.")
            else:
                try:
                    cuit = normalizar_cuit(cuit_raw)
                except (TypeError, ValueError):
                    bloqueos.append("El CUIT extraído de la liquidación no es válido.")
            if not documento.contratacion_id:
                bloqueos.append("La Liquidación de Pago no está asociada a una contratación vigente.")
                return (bloqueos, advertencias)
            contrato = session.scalar(select(ContratacionModel).where(
                ContratacionModel.id == documento.contratacion_id,
                ContratacionModel.expediente_id == expediente_id,
            ))
            if contrato is None or contrato.estado != "VIGENTE":
                bloqueos.append("La contratación asociada no existe o no está vigente.")
                return (bloqueos, advertencias)
            if cuit and cuit != normalizar_cuit(contrato.proveedor_cuit):
                bloqueos.append("El CUIT de la liquidación no coincide con el proveedor contratado.")
            if importe is not None and importe > 0:
                acumulado_otras = session.scalar(select(func.coalesce(func.sum(
                    DocumentoModel.importe_bruto_op
                ), 0)).where(
                    DocumentoModel.contratacion_id == contrato.id,
                    DocumentoModel.tipo == "OP",
                    DocumentoModel.estado_op == "VIGENTE",
                    DocumentoModel.numero_op.is_not(None),
                    DocumentoModel.secuencia != secuencia,
                )) or Decimal("0")
                if Decimal(acumulado_otras) + Decimal(str(importe)) > contrato.importe_vigente:
                    bloqueos.append("El importe bruto acumulado de Liquidaciones de Pago superaría el importe vigente contratado.")
            proveedor = session.get(ProveedorModel, contrato.proveedor_id)
            razon_social = (getattr(analisis, "proveedor", None) or "").strip().casefold()
            if (
                cuit
                and cuit == normalizar_cuit(contrato.proveedor_cuit)
                and proveedor
                and razon_social
                and " ".join(razon_social.split())
                != " ".join(proveedor.razon_social.strip().casefold().split())
            ):
                advertencias.append(
                    "La razón social de la liquidación difiere de la del proveedor contratado; el CUIT coincide."
                )
        return (bloqueos, advertencias)

    def crear(self, expediente_id: str, data: ContratacionCreate, actor: UsuarioRead) -> ContratacionRead:
        with self._factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == expediente_id).with_for_update())
            if expediente is None:
                raise KeyError(expediente_id)
            self._validar_abierto(expediente)
            proveedor = session.get(ProveedorModel, data.proveedor_id, with_for_update=True)
            if proveedor is None or not proveedor.activo:
                raise ContratacionConflictoError("El proveedor no existe o está inactivo.")
            model = ContratacionModel(
                id=str(uuid4()), expediente_id=expediente_id, proveedor_id=proveedor.id_proveedor,
                proveedor_cuit=proveedor.cuit, proveedor_razon_social=proveedor.razon_social, objeto=data.objeto,
                ejercicio=data.ejercicio or expediente.ejercicio,
                importe_original=data.importe_contratado, importe_vigente=data.importe_contratado,
                fecha=data.fecha, estado="VIGENTE", usuario_responsable=actor.id,
                creada_en=datetime.now(UTC).replace(tzinfo=None),
            )
            session.add(model)
            session.commit()
            return self._to_read(session, model)

    def modificar(self, contratacion_id: str, data: ModificacionContractualCreate, actor: UsuarioRead) -> ContratacionRead:
        with self._factory() as session:
            ubicacion = session.get(ContratacionModel, contratacion_id)
            if ubicacion is None:
                raise KeyError(contratacion_id)
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == ubicacion.expediente_id).with_for_update())
            model = session.scalar(select(ContratacionModel).where(ContratacionModel.id == contratacion_id).with_for_update())
            if model is None:
                raise KeyError(contratacion_id)
            self._validar_abierto(expediente)
            acumulado = session.scalar(bruto_op_validas_contratacion(model.id))
            if data.importe_nuevo < Decimal(acumulado):
                raise ContratacionConflictoError("El nuevo importe no puede ser menor al bruto acumulado de Liquidaciones de Pago válidas.")
            anterior = model.importe_vigente
            model.importe_vigente = data.importe_nuevo
            session.add(ModificacionContractualModel(
                id=str(uuid4()), contratacion_id=model.id, importe_anterior=anterior,
                importe_nuevo=data.importe_nuevo, motivo=data.motivo,
                fecha_hora=datetime.now(UTC).replace(tzinfo=None), usuario_id=actor.id,
            ))
            session.commit()
            return self._to_read(session, model)

    def anular(self, contratacion_id: str, motivo: str, actor: UsuarioRead) -> str:
        with self._factory() as session:
            ubicacion = session.get(ContratacionModel, contratacion_id)
            if ubicacion is None:
                raise KeyError(contratacion_id)
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == ubicacion.expediente_id).with_for_update())
            model = session.scalar(select(ContratacionModel).where(ContratacionModel.id == contratacion_id).with_for_update())
            if model is None:
                raise KeyError(contratacion_id)
            self._validar_abierto(expediente)
            op = session.scalar(select(DocumentoModel).where(
                DocumentoModel.contratacion_id == model.id, DocumentoModel.tipo == "OP",
                DocumentoModel.estado_op.in_(("VIGENTE", "PENDIENTE_IDENTIFICACION")),
            ).limit(1))
            if op is not None:
                raise ContratacionConflictoError("No se puede anular una contratación con Liquidaciones de Pago válidas asociadas.")
            model.estado = "ANULADA"
            session.add(ModificacionContractualModel(
                id=str(uuid4()), contratacion_id=model.id, importe_anterior=model.importe_vigente,
                importe_nuevo=Decimal("0"), motivo=motivo, fecha_hora=datetime.now(UTC).replace(tzinfo=None), usuario_id=actor.id,
            ))
            session.commit()
            return expediente.id

    def invalidar_op(self, documento_id: str, motivo: str, actor: UsuarioRead) -> str:
        try:
            secuencia = int(documento_id.removeprefix("DOC-"))
        except ValueError as exc:
            raise KeyError(documento_id) from exc
        with self._factory() as session:
            ubicacion = session.scalar(select(DocumentoModel).where(DocumentoModel.secuencia == secuencia))
            if ubicacion is None or ubicacion.tipo.upper() != "OP":
                raise KeyError(documento_id)
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == ubicacion.expediente_id).with_for_update())
            documento = session.scalar(select(DocumentoModel).where(DocumentoModel.secuencia == secuencia).with_for_update())
            if documento is None or documento.tipo.upper() != "OP":
                raise KeyError(documento_id)
            self._validar_abierto(expediente)
            acto = session.scalar(select(DisposicionModel).where(DisposicionModel.documento_op_secuencia == secuencia).limit(1))
            if acto is not None:
                raise ContratacionConflictoError("La Liquidación de Pago tiene una disposición emitida; su invalidación requiere un procedimiento administrativo específico.")
            if documento.estado_op == "INVALIDADA":
                raise ContratacionConflictoError("La Liquidación de Pago ya está invalidada.")
            if documento.liquidacion_distrito:
                self._bloquear_liquidacion(
                    session, documento.liquidacion_distrito, documento.liquidacion_fondo, documento.numero_op,
                )
            documento.estado_op = "INVALIDADA"
            documento.motivo_invalidacion_op = motivo
            documento.invalidada_en = datetime.now(UTC).replace(tzinfo=None)
            documento.invalidada_por = actor.id
            session.commit()
            return expediente.id

    def asociar_op_historica(
        self, expediente_id: str, documento_id: str, contratacion_id: str,
        analisis: AnalisisOPRead, actor: UsuarioRead,
    ) -> str | None:
        """Regulariza una OP preexistente con datos extraídos y vínculo explícito."""
        try:
            secuencia = int(documento_id.removeprefix("DOC-"))
        except ValueError as exc:
            raise KeyError(documento_id) from exc
        with self._factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id,
            ).with_for_update())
            if expediente is None:
                raise KeyError(expediente_id)
            self._validar_abierto(expediente)
            documento = session.scalar(select(DocumentoModel).where(
                DocumentoModel.secuencia == secuencia,
                DocumentoModel.expediente_id == expediente_id,
                DocumentoModel.tipo == "OP",
            ).with_for_update())
            if documento is None:
                raise KeyError(documento_id)
            if documento.estado_op == "INVALIDADA":
                raise ContratacionConflictoError("La Liquidación de Pago está invalidada y no puede regularizarse.")
            if documento.contratacion_id:
                raise ContratacionConflictoError("La Liquidación de Pago ya tiene una contratación asociada; no se permite reasignarla.")
            acto = session.scalar(select(DisposicionModel.id_disposicion).where(
                DisposicionModel.documento_op_secuencia == secuencia,
            ).limit(1))
            if acto is not None:
                raise ContratacionConflictoError("La Liquidación de Pago tiene una Disposición emitida; su asociación no puede modificarse en el circuito ordinario.")
            contratacion = session.scalar(select(ContratacionModel).where(
                ContratacionModel.id == contratacion_id,
                ContratacionModel.expediente_id == expediente_id,
                ContratacionModel.estado == "VIGENTE",
            ).with_for_update())
            if contratacion is None:
                raise ContratacionConflictoError("La contratación seleccionada no está vigente en este expediente.")
            importe = getattr(analisis, "importe_bruto", None)
            cuit_raw = getattr(analisis, "cuit", None)
            if importe is None or importe <= 0 or not cuit_raw:
                raise ContratacionConflictoError("El análisis de la liquidación debe obtener un CUIT y un importe bruto válidos.")
            try:
                cuit = normalizar_cuit(cuit_raw)
            except (TypeError, ValueError) as exc:
                raise ContratacionConflictoError("El CUIT extraído de la liquidación no es válido.") from exc
            if cuit != normalizar_cuit(contratacion.proveedor_cuit):
                raise ContratacionConflictoError("El CUIT de la liquidación no coincide con el proveedor contratado.")
            bruto = Decimal(str(importe)).quantize(Decimal("0.01"))
            numero = normalizar_liquidacion(getattr(analisis, "liquidacion", None))
            if not numero:
                documento.cuit_op = cuit
                documento.importe_bruto_op = bruto
                documento.estado_op = "PENDIENTE_IDENTIFICACION"
                session.commit()
                raise ContratacionConflictoError(
                    "No se identificó un número confiable de Liquidación de Pago; queda pendiente y no se asocia ni acumula."
                )
            acumulado = session.scalar(bruto_op_validas_contratacion(contratacion.id)) or Decimal("0")
            if Decimal(acumulado) + bruto > contratacion.importe_vigente:
                raise ContratacionConflictoError("El bruto acumulado de Liquidaciones de Pago supera el importe vigente contratado.")
            documento.contratacion_id = contratacion.id
            documento.asociada_en = datetime.now(UTC).replace(tzinfo=None)
            documento.asociada_por = actor.id
            documento.cuit_op = cuit
            documento.importe_bruto_op = bruto
            self._registrar_cambio_numero(session, documento, numero, actor, "REGULARIZACION_HISTORICA")
            self._fijar_liquidacion(session, expediente, documento, numero, analisis.liquidacion)
            documento.estado_op = "VIGENTE"
            self._asociar_configuracion_analizada(session, expediente, analisis)
            proveedor = session.get(ProveedorModel, contratacion.proveedor_id)
            razon_op = (getattr(analisis, "proveedor", None) or "").strip().casefold()
            warning = None
            if proveedor and razon_op and " ".join(razon_op.split()) != " ".join(proveedor.razon_social.strip().casefold().split()):
                warning = "La razón social de la liquidación difiere de la del proveedor contratado; el CUIT coincide."
            session.commit()
            return warning

    def registrar_analisis_op(
        self, expediente_id: str, documento_id: str, analisis: AnalisisOPRead,
        actor: UsuarioRead | None = None,
    ) -> str | None:
        """Valida y persiste los datos económicos extraídos de la liquidación de forma serializada."""
        try:
            secuencia = int(documento_id.removeprefix("DOC-"))
        except ValueError as exc:
            raise KeyError(documento_id) from exc
        with self._factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(ExpedienteModel.id == expediente_id).with_for_update())
            if expediente is None:
                raise KeyError(expediente_id)
            if expediente.estado in ESTADOS_TERMINALES_ORDINARIOS:
                raise ExpedienteTerminalError(expediente_id, expediente.estado)
            documento = session.scalar(select(DocumentoModel).where(
                DocumentoModel.secuencia == secuencia,
                DocumentoModel.expediente_id == expediente_id,
                DocumentoModel.tipo == "OP",
            ).with_for_update())
            if documento is None:
                raise KeyError(documento_id)
            if documento.estado_op == "INVALIDADA":
                raise ContratacionConflictoError("La Liquidación de Pago está invalidada y no puede habilitar continuidad administrativa.")
            if not documento.liquidacion_original:
                _, fondo = self._ambito_liquidacion(session, expediente)
                self._validar_circuito_liquidacion(expediente, fondo)
            importe_bruto = getattr(analisis, "importe_bruto", None)
            cuit_analisis = getattr(analisis, "cuit", None)
            if importe_bruto is None or importe_bruto <= 0 or not cuit_analisis:
                raise ContratacionConflictoError("El análisis no obtuvo CUIT e importe bruto verificables.")
            try:
                cuit = normalizar_cuit(cuit_analisis)
            except (TypeError, ValueError) as exc:
                raise ContratacionConflictoError("El CUIT extraído de la liquidación no es válido.") from exc
            bruto = Decimal(str(importe_bruto)).quantize(Decimal("0.01"))
            numero_extraido = normalizar_liquidacion(getattr(analisis, "liquidacion", None))
            numero = documento.numero_op if documento.liquidacion_original else numero_extraido
            if documento.liquidacion_original and numero_extraido and numero_extraido != numero:
                raise ContratacionConflictoError("El PDF difiere de la Liquidación de Pago confirmada.")
            identificacion_pendiente = numero is None
            if not documento.contratacion_id:
                # Historical cases retain their own OP values without deriving a contract.
                if session.scalar(select(ContratacionModel.id).where(ContratacionModel.expediente_id == expediente_id).limit(1)):
                    raise ContratacionConflictoError("La Liquidación de Pago no está asociada a una contratación.")
                documento.cuit_op = cuit
                documento.importe_bruto_op = bruto
                if numero_extraido:
                    self._registrar_cambio_numero(session, documento, numero_extraido, actor, "ANALISIS_OP")
                if numero and not documento.liquidacion_original:
                    self._fijar_liquidacion(session, expediente, documento, numero, analisis.liquidacion)
                documento.estado_op = "PENDIENTE_IDENTIFICACION" if identificacion_pendiente else "VIGENTE"
                self._asociar_configuracion_analizada(session, expediente, analisis)
                session.commit()
                return self._advertencia_identificacion(identificacion_pendiente)
            contratacion = session.scalar(select(ContratacionModel).where(
                ContratacionModel.id == documento.contratacion_id,
                ContratacionModel.expediente_id == expediente_id,
                ContratacionModel.estado == "VIGENTE",
            ).with_for_update())
            if contratacion is None:
                raise ContratacionConflictoError("La contratación vinculada no está vigente.")
            if cuit != normalizar_cuit(contratacion.proveedor_cuit):
                raise ContratacionConflictoError("El CUIT de la liquidación no coincide con el proveedor contratado.")
            acumulado_otras = session.scalar(bruto_op_validas_contratacion(contratacion.id).where(DocumentoModel.secuencia != secuencia)) or Decimal("0")
            if not identificacion_pendiente and Decimal(acumulado_otras) + bruto > contratacion.importe_vigente:
                raise ContratacionConflictoError("El bruto acumulado de Liquidaciones de Pago supera el importe vigente contratado.")
            documento.cuit_op = cuit
            documento.importe_bruto_op = bruto
            if numero_extraido:
                self._registrar_cambio_numero(session, documento, numero_extraido, actor, "ANALISIS_OP")
            if numero and not documento.liquidacion_original:
                self._fijar_liquidacion(session, expediente, documento, numero, analisis.liquidacion)
            documento.estado_op = "PENDIENTE_IDENTIFICACION" if identificacion_pendiente else "VIGENTE"
            contexto_uc = getattr(analisis, "contexto_uc", None)
            if contexto_uc:
                if documento.contexto_uc is None:
                    session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
                    uc = session.get(ConfiguracionUCModel, contexto_uc["id_configuracion"])
                    fecha_op = date.fromisoformat(contexto_uc["fecha_op"])
                    if (uc is None or uc.estado != "VIGENTE" or uc.fecha_inicio_vigencia > fecha_op
                            or (uc.fecha_fin_vigencia and uc.fecha_fin_vigencia < fecha_op)
                            or Decimal(contexto_uc["importe_base"]) != contratacion.importe_vigente):
                        raise ContratacionConflictoError("La UC o el importe contractual cambiaron. Volvé a analizar la Liquidación de Pago.")
                    if contratacion.encuadre_uc is None:
                        contratacion.encuadre_uc = contexto_uc["encuadre"]
                    encuadre = contratacion.encuadre_uc
                    if encuadre != contexto_uc["encuadre"]:
                        contexto_uc = {**contexto_uc, "encuadre": encuadre}
                        analisis.contexto_uc = contexto_uc
                        analisis.procedimiento = encuadre["procedimiento"]
                        analisis.articulo = encuadre["articulo"]
                        analisis.inciso = encuadre["inciso"]
                        analisis.encuadre_legal = encuadre["fundamento"]
                        analisis.advertencias.append("Se conserva el encuadre ya registrado por otra Liquidación de Pago de esta contratación.")
                    documento.contexto_uc = contexto_uc
                if documento.ejercicio_imputacion is None:
                    documento.ejercicio_imputacion = analisis.ejercicio_imputacion
            else:
                self._asociar_configuracion_analizada(session, expediente, analisis)
            razon_op = (getattr(analisis, "proveedor", None) or "").strip().casefold()
            razon_contratada = session.get(ProveedorModel, contratacion.proveedor_id)
            warning = self._advertencia_identificacion(identificacion_pendiente)
            if razon_op and razon_contratada and " ".join(razon_op.split()) != " ".join(razon_contratada.razon_social.strip().casefold().split()):
                razon_warning = "La razón social de la liquidación difiere de la del proveedor contratado; el CUIT coincide."
                warning = f"{warning} {razon_warning}" if warning else razon_warning
            session.commit()
            return warning

    @staticmethod
    def _asociar_configuracion_analizada(session, expediente, analisis: AnalisisOPRead) -> None:
        candidata = getattr(analisis, "configuracion_uc_candidata", None)
        if candidata is None:
            return
        if expediente.configuracion_uc_id not in (None, candidata):
            raise ContratacionConflictoError("La configuración UC cambió durante el análisis. Volvé a analizar la Liquidación de Pago.")
        if expediente.configuracion_uc_id is None:
            session.get(ParametrosInstitucionalesModel, 1, with_for_update=True)
            uc = session.get(ConfiguracionUCModel, candidata)
            referencia = expediente.creado.date()
            if (uc is None or uc.fecha_inicio_vigencia > referencia
                    or (uc.fecha_fin_vigencia and uc.fecha_fin_vigencia < referencia)):
                raise ContratacionConflictoError("La configuración UC cambió durante el análisis. Volvé a analizar la Liquidación de Pago.")
        expediente.configuracion_uc_id = candidata

    @staticmethod
    def _advertencia_identificacion(pendiente: bool) -> str | None:
        if pendiente:
            return "No se identificó un número confiable de Liquidación de Pago. No se acumula ni se puede emitir una Disposición hasta regularizarlo."
        return None

    @staticmethod
    def _registrar_cambio_numero(
        session: Session, documento: DocumentoModel, nuevo: str,
        actor: UsuarioRead | None, metodo: str, motivo: str | None = None,
    ) -> None:
        anterior = documento.numero_op
        if anterior == nuevo:
            return
        if actor is None:
            raise ContratacionConflictoError(
                "Se requiere usuario autenticado para registrar la identificación de la liquidación."
            )
        session.add(IdentificacionOPModel(
            id=str(uuid4()), documento_secuencia=documento.secuencia,
            numero_anterior=anterior, numero_nuevo=nuevo,
            motivo=motivo or (
                "Número transcripto desde el documento original y confirmado por el responsable."
                if metodo == "TRANSCRIPCION_VERIFICADA"
                else "Número obtenido del análisis del documento OP."
            ),
            registrada_en=datetime.now(UTC).replace(tzinfo=None),
            usuario_id=actor.id, metodo=metodo,
        ))

    @staticmethod
    def _ambito_liquidacion(session, expediente):
        parametros = session.get(ParametrosInstitucionalesModel, 1)
        decision = (
            session.get(DecisionAdministrativaModel, expediente.decision_administrativa_id)
            if expediente.decision_administrativa_id else None
        )
        fondo = (decision.fondo_interviniente if decision else None) or expediente.tipo_tramite
        return parametros.codigo_distrito if parametros else None, fondo

    @staticmethod
    def _liquidaciones_del_ambito(distrito, fondo, numero, documento):
        return select(DocumentoModel).where(
            DocumentoModel.liquidacion_distrito == distrito,
            DocumentoModel.liquidacion_fondo == fondo,
            DocumentoModel.numero_op == numero,
            DocumentoModel.tipo == "OP",
            DocumentoModel.secuencia != documento.secuencia,
        )

    def _duplicada_liquidacion(self, session, expediente, documento, numero):
        distrito, fondo = self._ambito_liquidacion(session, expediente)
        if distrito is None:
            return "Configurá el distrito institucional antes de identificar la Liquidación de Pago."
        consulta = self._liquidaciones_del_ambito(distrito, fondo, numero, documento)
        vigente = session.scalar(consulta.where(DocumentoModel.estado_op == "VIGENTE"))
        if vigente:
            anterior = session.scalar(select(ExpedienteModel.numero_interno).where(
                ExpedienteModel.id == vigente.expediente_id,
            ))
            return f"La Liquidación de Pago {numero} ya está vigente en el expediente {anterior}."
        return None

    @staticmethod
    def _bloquear_liquidacion(session, distrito, fondo, numero):
        if session.get_bind().dialect.name == "postgresql":
            session.execute(select(func.pg_advisory_xact_lock(
                func.hashtextextended(f"liquidacion:{distrito}:{fondo}:{numero}", 0),
            )))

    def _fijar_liquidacion(self, session, expediente, documento, numero, original):
        distrito, fondo = self._ambito_liquidacion(session, expediente)
        self._validar_circuito_liquidacion(expediente, fondo)
        if distrito is None:
            raise ContratacionConflictoError("Configurá el distrito institucional antes de identificar la Liquidación de Pago.")
        # Serializa altas e invalidaciones del mismo identificador entre expedientes.
        self._bloquear_liquidacion(session, distrito, fondo, numero)
        duplicada = self._duplicada_liquidacion(session, expediente, documento, numero)
        if duplicada:
            raise ContratacionConflictoError(duplicada)
        invalidadas = self._liquidaciones_del_ambito(distrito, fondo, numero, documento).where(
            DocumentoModel.estado_op == "INVALIDADA",
        ).order_by(DocumentoModel.invalidada_en.desc(), DocumentoModel.secuencia.desc())
        anterior = session.scalar(invalidadas.limit(1))
        documento.sustituye_liquidacion_secuencia = anterior.secuencia if anterior else None
        documento.numero_op = numero
        documento.liquidacion_original = original
        documento.liquidacion_distrito = distrito
        documento.liquidacion_fondo = fondo

    @staticmethod
    def _validar_circuito_liquidacion(expediente, fondo):
        if expediente.tipo_tramite != "FONDO_COMPENSADOR" or fondo != "FONDO_COMPENSADOR":
            raise ContratacionConflictoError(
                "El circuito de Liquidaciones de Pago solo está implementado para Fondo Compensador."
            )

    def regularizar_identificacion_op(
        self, expediente_id: str, documento_id: str,
        data: IdentificacionOPCreate, actor: UsuarioRead,
    ) -> DocumentoRead:
        try:
            secuencia = int(documento_id.removeprefix("DOC-"))
        except ValueError as exc:
            raise KeyError(documento_id) from exc
        numero = normalizar_liquidacion(data.numero_op)
        if numero is None:
            raise ContratacionConflictoError("El número no es verificable; transcriba el identificador visible en el documento original.")
        with self._factory() as session:
            expediente = session.scalar(select(ExpedienteModel).where(
                ExpedienteModel.id == expediente_id,
            ).with_for_update())
            if expediente is None:
                raise KeyError(expediente_id)
            self._validar_abierto(expediente)
            documento = session.scalar(select(DocumentoModel).where(
                DocumentoModel.secuencia == secuencia,
                DocumentoModel.expediente_id == expediente_id,
                DocumentoModel.tipo == "OP",
            ).with_for_update())
            if documento is None:
                raise KeyError(documento_id)
            if documento.estado_op == "INVALIDADA":
                raise ContratacionConflictoError("No se puede identificar una Liquidación de Pago invalidada.")
            if documento.liquidacion_original:
                raise ContratacionConflictoError("La Liquidación de Pago ya tiene un número; las correcciones de una identificación existente requieren revisión específica.")
            if session.scalar(select(DisposicionModel.id_disposicion).where(
                DisposicionModel.documento_op_secuencia == secuencia,
            ).limit(1)) is not None:
                raise ContratacionConflictoError("La Liquidación de Pago tiene una Disposición emitida; no se puede modificar su identificación por el circuito ordinario.")
            if documento.importe_bruto_op is None or documento.importe_bruto_op <= 0 or not documento.cuit_op:
                raise ContratacionConflictoError("Primero analice la Liquidación de Pago y obtenga un bruto positivo y un CUIT verificable.")
            if documento.contratacion_id:
                contratacion = session.scalar(select(ContratacionModel).where(
                    ContratacionModel.id == documento.contratacion_id,
                    ContratacionModel.expediente_id == expediente_id,
                    ContratacionModel.estado == "VIGENTE",
                ).with_for_update())
                if contratacion is None:
                    raise ContratacionConflictoError("La contratación asociada no está vigente.")
                if normalizar_cuit(documento.cuit_op) != normalizar_cuit(contratacion.proveedor_cuit):
                    raise ContratacionConflictoError("El CUIT de la liquidación no coincide con el proveedor contratado.")
                acumulado = session.scalar(bruto_op_validas_contratacion(contratacion.id).where(DocumentoModel.secuencia != secuencia)) or Decimal("0")
                if Decimal(acumulado) + documento.importe_bruto_op > contratacion.importe_vigente:
                    raise ContratacionConflictoError("El bruto acumulado de Liquidaciones de Pago supera el importe vigente contratado.")
            elif session.scalar(select(ContratacionModel.id).where(
                ContratacionModel.expediente_id == expediente_id,
            ).limit(1)) is not None:
                raise ContratacionConflictoError("Asocie primero la Liquidación de Pago a una contratación para validar CUIT y saldo.")
            self._registrar_cambio_numero(
                session, documento, numero, actor, "TRANSCRIPCION_VERIFICADA", data.motivo,
            )
            self._fijar_liquidacion(session, expediente, documento, numero, data.numero_op)
            documento.estado_op = "VIGENTE"
            session.commit()
            return documento_a_schema(documento)

    @staticmethod
    def _validar_abierto(expediente: ExpedienteModel | None) -> None:
        if expediente is None:
            raise KeyError("expediente")
        if expediente.estado in ESTADOS_TERMINALES_ORDINARIOS:
            raise ContratacionConflictoError("No se permiten cambios contractuales en expedientes cerrados o archivados.")
