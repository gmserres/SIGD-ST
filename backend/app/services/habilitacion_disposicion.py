from dataclasses import dataclass
from typing import Any

from app.domain.estados import EstadoExpediente


@dataclass(frozen=True)
class MotivoNoHabilitacion:
    codigo: str
    descripcion: str


@dataclass(frozen=True)
class HabilitacionDisposicion:
    habilitada: bool
    motivos: tuple[MotivoNoHabilitacion, ...]


@dataclass(frozen=True)
class ContextoEmisionDisposicion:
    expediente: Any
    decision: Any | None
    analisis_op: Any | None
    documento_op_id: str | None = None
    fondo_interviniente: str | None = None
    numero_liquidacion: str | None = None


class EvaluadorHabilitacionDisposicion:
    def __init__(
        self,
        expediente_service,
        decision_service,
        analisis_op_service,
        documento_service,
        validacion_service,
    ) -> None:
        self._expedientes = expediente_service
        self._decisiones = decision_service
        self._analisis_op = analisis_op_service
        self._documentos = documento_service
        self._validacion = validacion_service

    def evaluar(self, expediente_id: str) -> HabilitacionDisposicion:
        resultado, _ = self.evaluar_para_emision(expediente_id)
        return resultado

    def evaluar_para_emision(
        self,
        expediente_id: str,
    ) -> tuple[HabilitacionDisposicion, ContextoEmisionDisposicion]:
        expediente = self._expedientes.obtener(expediente_id)
        motivos: list[MotivoNoHabilitacion] = []

        if expediente.estado == EstadoExpediente.PENDIENTE_REVALIDACION:
            motivos.append(
                MotivoNoHabilitacion(
                    "PENDIENTE_REVALIDACION",
                    "El Expediente requiere una nueva validación "
                    "administrativa.",
                )
            )
        elif expediente.estado != EstadoExpediente.VALIDADO:
            motivos.append(
                MotivoNoHabilitacion(
                    "EXPEDIENTE_NO_VALIDADO",
                    "El Expediente no se encuentra en estado VALIDADO.",
                )
            )

        validacion_vigente = self._validacion.obtener_vigente(
            expediente_id
        )
        if (
            validacion_vigente is None
            and expediente.estado
            != EstadoExpediente.PENDIENTE_REVALIDACION
        ):
            motivos.append(
                MotivoNoHabilitacion(
                    "SIN_VALIDACION_VIGENTE",
                    "El Expediente no posee una validación administrativa "
                    "vigente.",
                )
            )

        documentos = self._documentos.listar_por_expediente(expediente_id)
        tiene_op = any(documento.tipo.upper() == "OP" for documento in documentos)
        if not tiene_op:
            motivos.append(
                MotivoNoHabilitacion(
                    "SIN_OP",
                    "El Expediente no posee una Liquidación de Pago asociada.",
                )
            )

        decision = None
        datos_insuficientes = any(
            not (getattr(expediente, nombre, None) or "").strip()
            for nombre in (
                "numero_disposicion",
                "objeto",
                "establecimiento",
                "decision_administrativa_id",
            )
        )
        if not datos_insuficientes:
            try:
                decision = self._decisiones.obtener_por_id(
                    expediente.decision_administrativa_id
                )
            except KeyError:
                datos_insuficientes = True
            else:
                if not (decision.fondo_interviniente or "").strip():
                    datos_insuficientes = True

        if not expediente.configuracion_uc_id:
            datos_insuficientes = True

        analisis = None
        if tiene_op and expediente.configuracion_uc_id:
            try:
                analisis = self._analisis_op.analizar(expediente_id)
            except (FileNotFoundError, ValueError):
                analisis = None

            if analisis is None or any(
                valor is None
                or (isinstance(valor, str) and not valor.strip())
                for valor in (
                    getattr(analisis, "liquidacion", None),
                    getattr(analisis, "proveedor", None),
                    getattr(analisis, "cuit", None),
                    getattr(analisis, "importe_bruto", None),
                    getattr(analisis, "valor_uc", None),
                    getattr(analisis, "cantidad_uc", None),
                    getattr(analisis, "procedimiento", None),
                    getattr(analisis, "norma_uc", None),
                )
            ):
                motivos.append(
                    MotivoNoHabilitacion(
                        "OP_NO_APTA",
                        "La Liquidación de Pago no permite obtener los datos "
                        "necesarios para emitir.",
                    )
                )

        if datos_insuficientes:
            motivos.append(
                MotivoNoHabilitacion(
                    "DATOS_INSUFICIENTES",
                    "Falta información mínima requerida para emitir la "
                    "Disposición.",
                )
            )

        resultado = HabilitacionDisposicion(
            habilitada=not motivos,
            motivos=tuple(motivos),
        )
        return resultado, ContextoEmisionDisposicion(
            expediente=expediente,
            decision=decision,
            analisis_op=analisis,
        )

    def evaluar_para_emision_documento(
        self,
        expediente_id: str,
        documento_op_id: str,
    ) -> tuple[HabilitacionDisposicion, ContextoEmisionDisposicion]:
        expediente = self._expedientes.obtener(expediente_id)
        motivos: list[MotivoNoHabilitacion] = []

        if expediente.estado == EstadoExpediente.PENDIENTE_REVALIDACION:
            motivos.append(MotivoNoHabilitacion(
                "PENDIENTE_REVALIDACION",
                "El Expediente requiere una nueva validación administrativa.",
            ))
        elif expediente.estado != EstadoExpediente.VALIDADO:
            motivos.append(MotivoNoHabilitacion(
                "EXPEDIENTE_NO_VALIDADO",
                "El Expediente no se encuentra en estado VALIDADO.",
            ))

        if (
            self._validacion.obtener_vigente(expediente_id) is None
            and expediente.estado != EstadoExpediente.PENDIENTE_REVALIDACION
        ):
            motivos.append(MotivoNoHabilitacion(
                "SIN_VALIDACION_VIGENTE",
                "El Expediente no posee una validación administrativa vigente.",
            ))

        documento = self._documentos.obtener_por_id(documento_op_id)
        documento_valido = True
        if documento is None:
            documento_valido = False
            motivos.append(MotivoNoHabilitacion(
                "SIN_OP", "La Liquidación de Pago solicitada no existe."
            ))
        elif documento.expediente_id != expediente_id:
            documento_valido = False
            motivos.append(MotivoNoHabilitacion(
                "OP_AJENA",
                "La Liquidación de Pago no pertenece al Expediente.",
            ))
        elif documento.tipo.upper() != "OP":
            documento_valido = False
            motivos.append(MotivoNoHabilitacion(
                "DOCUMENTO_NO_ES_OP",
                "El documento solicitado no es una Liquidación de Pago.",
            ))
        elif documento.estado_op != "VIGENTE" or not documento.liquidacion_original:
            documento_valido = False
            motivos.append(MotivoNoHabilitacion(
                "LIQUIDACION_NO_IDENTIFICADA",
                "La Liquidación de Pago debe estar identificada y vigente.",
            ))

        decision = None
        fc_manual = (
            expediente.tipo_tramite == "FONDO_COMPENSADOR"
            and expediente.solicitud_intervencion_id is None
        )
        requeridos = ("objeto", "establecimiento")
        if not fc_manual:
            requeridos += ("decision_administrativa_id",)
        datos_insuficientes = any(
            not (getattr(expediente, nombre, None) or "").strip()
            for nombre in requeridos
        )
        if fc_manual and not (expediente.id_suna or "").strip():
            datos_insuficientes = True
        if not datos_insuficientes and not fc_manual:
            try:
                decision = self._decisiones.obtener_por_id(
                    expediente.decision_administrativa_id
                )
            except KeyError:
                datos_insuficientes = True
            else:
                if not (decision.fondo_interviniente or "").strip():
                    datos_insuficientes = True
                elif (
                    expediente.tipo_tramite == "FONDO_COMPENSADOR"
                    and decision.fondo_interviniente != "FONDO_COMPENSADOR"
                ):
                    motivos.append(MotivoNoHabilitacion(
                        "FONDO_INTERVINIENTE_INCOMPATIBLE",
                        "La Decisión asociada indica un Fondo Interviniente distinto del tipo de trámite Fondo Compensador.",
                    ))
        uc_por_op = getattr(expediente, "ejercicio", None) is not None and bool(getattr(documento, "contratacion_id", None))
        if not uc_por_op and not expediente.configuracion_uc_id:
            datos_insuficientes = True

        analisis = None
        if documento_valido and (uc_por_op or expediente.configuracion_uc_id):
            try:
                analisis = self._analisis_op.reconstruir_documento(
                    expediente_id, documento_op_id
                )
            except (FileNotFoundError, LookupError, ValueError) as exc:
                analisis = None
                if uc_por_op:
                    motivos.append(MotivoNoHabilitacion("UC_OP_NO_DISPONIBLE", str(exc)))
            if uc_por_op and analisis is not None and (
                analisis.procedimiento != "Factura Conformada" or (analisis.articulo or "").strip() != "18"
                or (analisis.inciso or "").strip().upper() != "C"
                or "13.981" not in (analisis.encuadre_legal or "")
            ):
                motivos.append(MotivoNoHabilitacion(
                    "FUNDAMENTO_INCOMPLETO", "El procedimiento carece de fundamento documental aprobado para emitir en Fondo Compensador.",
                ))
            if analisis is None or any(
                valor is None
                or (isinstance(valor, str) and not valor.strip())
                for valor in (
                    getattr(analisis, "importe_bruto", None),
                    getattr(analisis, "valor_uc", None),
                    getattr(analisis, "cantidad_uc", None),
                    getattr(analisis, "procedimiento", None),
                    getattr(analisis, "norma_uc", None),
                )
            ):
                motivos.append(MotivoNoHabilitacion(
                    "OP_NO_APTA",
                    "La Liquidación de Pago no permite obtener los datos necesarios para emitir.",
                ))

        if datos_insuficientes:
            motivos.append(MotivoNoHabilitacion(
                "DATOS_INSUFICIENTES",
                "Falta información mínima requerida para emitir la Disposición.",
            ))

        return HabilitacionDisposicion(
            habilitada=not motivos,
            motivos=tuple(motivos),
        ), ContextoEmisionDisposicion(
            expediente=expediente,
            decision=decision,
            analisis_op=analisis,
            documento_op_id=documento_op_id,
            numero_liquidacion=documento.numero_op if documento_valido else None,
            fondo_interviniente=(
                decision.fondo_interviniente
                if decision is not None
                else expediente.tipo_tramite if fc_manual else None
            ),
        )
