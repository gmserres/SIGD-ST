from collections.abc import Callable
from app.domain.finalizacion_expediente import ESTADOS_TERMINALES_ORDINARIOS, ExpedienteTerminalError

from app.domain.control_proveedor_op import (
    ControlProveedorOPResultado,
    comparar_proveedor_op,
)
from app.repositories.seleccion_proveedor_repository import (
    SeleccionProveedorRepository,
)
from app.schemas.control_proveedor_op import (
    ControlProveedorOPRead,
    EstadoControlProveedorOPAdministrativo,
)
from app.services.analisis_op import (
    AnalisisOPService,
    DocumentoNoEsOPError,
    DocumentoOPExpedienteInconsistenteError,
    DocumentoOPNoEncontradoError,
)
from app.services.documentos import DocumentoService
from app.services.expedientes import ExpedienteService


ComparadorProveedorOP = Callable[
    ...,
    ControlProveedorOPResultado,
]


class AnalisisOPDocumentoInconsistenteError(RuntimeError):
    def __init__(
        self,
        documento_op_id: str,
        documento_analizado_id: str | None,
    ) -> None:
        self.documento_op_id = documento_op_id
        self.documento_analizado_id = documento_analizado_id
        super().__init__(
            "El análisis de la Liquidación de Pago no corresponde al Documento solicitado."
        )


class ControlProveedorOPService:
    def __init__(
        self,
        expediente_service: ExpedienteService,
        documento_service: DocumentoService,
        seleccion_proveedor_repository: (
            SeleccionProveedorRepository
        ),
        analisis_op_service: AnalisisOPService,
        comparador: ComparadorProveedorOP = comparar_proveedor_op,
        *,
        contrataciones_service=None,
    ) -> None:
        self._expediente_service = expediente_service
        self._documento_service = documento_service
        self._seleccion_proveedor_repository = (
            seleccion_proveedor_repository
        )
        self._analisis_op_service = analisis_op_service
        self._comparador = comparador
        self._contrataciones = contrataciones_service

    def ejecutar(
        self,
        expediente_id: str,
        documento_op_id: str,
    ) -> ControlProveedorOPRead:
        return self._controlar(
            expediente_id,
            documento_op_id,
            reconstruir=False,
        )

    def consultar(
        self,
        expediente_id: str,
        documento_op_id: str,
    ) -> ControlProveedorOPRead:
        return self._controlar(
            expediente_id,
            documento_op_id,
            reconstruir=True,
        )

    def _controlar(
        self,
        expediente_id: str,
        documento_op_id: str,
        *,
        reconstruir: bool,
    ) -> ControlProveedorOPRead:
        expediente = self._expediente_service.obtener(
            expediente_id
        )
        if not reconstruir and getattr(expediente, "estado", None) in ESTADOS_TERMINALES_ORDINARIOS:
            raise ExpedienteTerminalError(expediente_id, expediente.estado)
        documento = self._validar_documento_op(
            expediente_id,
            documento_op_id,
        )
        if getattr(documento, "estado_op", None) == "INVALIDADA":
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=expediente.solicitud_intervencion_id,
                estado=EstadoControlProveedorOPAdministrativo.OP_INVALIDADA,
                contratacion_id=documento.contratacion_id,
                mensaje="La Liquidación de Pago está invalidada y no puede habilitarse ni generar una Disposición.",
                proxima_accion="Incorporar la Liquidación de Pago correcta asociada a su contratación.",
            )

        if (
            getattr(expediente, "tipo_tramite", None) == "FONDO_COMPENSADOR"
            and expediente.solicitud_intervencion_id is None
            and getattr(documento, "contratacion_id", None) is None
        ):
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=None,
                estado=EstadoControlProveedorOPAdministrativo.CONTRATACION_NO_VERIFICABLE,
                mensaje="La Liquidación de Pago debe vincularse a una contratación específica antes de controlar al proveedor.",
                proxima_accion="Asociar esta Liquidación de Pago a la contratación correspondiente del Expediente.",
            )

        if (
            getattr(expediente, "tipo_tramite", None) == "FONDO_COMPENSADOR"
            and getattr(documento, "contratacion_id", None) is not None
            and self._contrataciones is not None
        ):
            return self._controlar_contratacion(
                expediente_id, documento_op_id, expediente, documento,
                reconstruir=reconstruir,
            )

        solicitud_id = expediente.solicitud_intervencion_id
        if solicitud_id is None:
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=None,
                estado=(
                    EstadoControlProveedorOPAdministrativo
                    .SIN_SOLICITUD_ASOCIADA
                ),
            )

        seleccion = (
            self._seleccion_proveedor_repository
            .obtener_vigente_por_expediente(expediente_id)
        )
        if seleccion is None:
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=solicitud_id,
                estado=(
                    EstadoControlProveedorOPAdministrativo
                    .SIN_PROVEEDOR_SELECCIONADO
                ),
            )

        if (
            seleccion.expediente_id != expediente_id
            or seleccion.solicitud_intervencion_id != solicitud_id
        ):
            raise RuntimeError(
                "La selección vigente no corresponde al Expediente."
            )

        if reconstruir:
            analisis = (
                self._analisis_op_service.reconstruir_documento(
                    expediente_id,
                    documento_op_id,
                )
            )
        else:
            analisis = (
                self._analisis_op_service.analizar_documento(
                    expediente_id,
                    documento_op_id,
                    diferir_configuracion=True,
                )
            )

        if analisis.documento_op_id != documento_op_id:
            raise AnalisisOPDocumentoInconsistenteError(
                documento_op_id,
                analisis.documento_op_id,
            )

        comparacion = self._comparador(
            proveedor_cuit=seleccion.proveedor_cuit,
            proveedor_razon_social=(
                seleccion.proveedor_razon_social
            ),
            cuit_detectado=analisis.cuit,
            razon_social_detectada=analisis.proveedor,
        )
        return ControlProveedorOPRead(
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            solicitud_intervencion_id=solicitud_id,
            seleccion_proveedor_id=seleccion.id_seleccion,
            contratacion_id=None,
            estado=EstadoControlProveedorOPAdministrativo(
                comparacion.estado.value
            ),
            cuit_seleccionado=comparacion.cuit_seleccionado,
            cuit_detectado=comparacion.cuit_detectado,
            razon_social_seleccionada=(
                comparacion.razon_social_seleccionada
            ),
            razon_social_detectada=(
                comparacion.razon_social_detectada
            ),
            advertencias=list(comparacion.advertencias),
            modo_analisis=getattr(analisis, "modo", None),
        )

    def _validar_documento_op(
        self,
        expediente_id: str,
        documento_op_id: str,
    ):
        documento = self._documento_service.obtener_por_id(
            documento_op_id
        )
        if documento is None:
            raise DocumentoOPNoEncontradoError(documento_op_id)
        if documento.expediente_id != expediente_id:
            raise DocumentoOPExpedienteInconsistenteError(
                documento_op_id,
                expediente_id,
            )
        if documento.tipo.upper() != "OP":
            raise DocumentoNoEsOPError(documento_op_id)
        return documento

    def _controlar_contratacion(
        self, expediente_id: str, documento_op_id: str, expediente, documento,
        *, reconstruir: bool,
    ) -> ControlProveedorOPRead:
        contrato = self._contrataciones.proveedor_contratacion_op(
            expediente_id, documento.contratacion_id
        )
        if contrato is None or contrato.estado_contratacion != "VIGENTE":
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=expediente.solicitud_intervencion_id,
                estado=EstadoControlProveedorOPAdministrativo.CONTRATACION_NO_VERIFICABLE,
                contratacion_id=documento.contratacion_id,
                mensaje="La Liquidación de Pago no tiene una contratación vigente verificable en este Expediente.",
                proxima_accion="Revisar la asociación de la Liquidación de Pago con una contratación vigente.",
            )
        if not contrato.proveedor_activo:
            return self._resultado_sin_trazabilidad(
                expediente_id=expediente_id,
                documento_op_id=documento_op_id,
                solicitud_id=expediente.solicitud_intervencion_id,
                estado=EstadoControlProveedorOPAdministrativo.PROVEEDOR_CONTRATADO_INACTIVO,
                contratacion_id=contrato.contratacion_id,
                mensaje="El proveedor de la contratación está inactivo en el Maestro de Proveedores.",
                proxima_accion="Regularizar el estado del proveedor por el circuito administrativo vigente.",
            )
        if reconstruir:
            analisis = self._analisis_op_service.reconstruir_documento(expediente_id, documento_op_id)
        else:
            analisis = self._analisis_op_service.analizar_documento(
                expediente_id, documento_op_id, diferir_configuracion=True,
            )
        if analisis.documento_op_id != documento_op_id:
            raise AnalisisOPDocumentoInconsistenteError(
                documento_op_id, analisis.documento_op_id
            )
        comparacion = self._comparador(
            proveedor_cuit=contrato.proveedor_cuit,
            proveedor_razon_social=contrato.proveedor_razon_social,
            cuit_detectado=analisis.cuit,
            razon_social_detectada=analisis.proveedor,
        )
        return ControlProveedorOPRead(
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            solicitud_intervencion_id=expediente.solicitud_intervencion_id,
            seleccion_proveedor_id=None,
            contratacion_id=contrato.contratacion_id,
            estado=EstadoControlProveedorOPAdministrativo(comparacion.estado.value),
            cuit_seleccionado=comparacion.cuit_seleccionado,
            cuit_detectado=comparacion.cuit_detectado,
            razon_social_seleccionada=comparacion.razon_social_seleccionada,
            razon_social_detectada=comparacion.razon_social_detectada,
            advertencias=list(comparacion.advertencias),
            modo_analisis=getattr(analisis, "modo", None),
        )

    @staticmethod
    def _resultado_sin_trazabilidad(
        *,
        expediente_id: str,
        documento_op_id: str,
        solicitud_id: str | None,
        estado: EstadoControlProveedorOPAdministrativo,
        contratacion_id: str | None = None,
        mensaje: str | None = None,
        proxima_accion: str | None = None,
    ) -> ControlProveedorOPRead:
        return ControlProveedorOPRead(
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            solicitud_intervencion_id=solicitud_id,
            seleccion_proveedor_id=None,
            contratacion_id=contratacion_id,
            estado=estado,
            cuit_seleccionado=None,
            cuit_detectado=None,
            razon_social_seleccionada=None,
            razon_social_detectada=None,
            advertencias=[mensaje] if mensaje else [],
            modo_analisis=None,
        )
