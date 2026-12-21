from dataclasses import asdict

from app.domain.control_proveedor_op import EstadoControlProveedorOP
from app.domain.control_proveedor_op import EstadoControlProveedorOP
from app.domain.habilitacion_proveedor_op import (
    EstadoHabilitacionProveedorOP,
    HabilitacionProveedorOP,
)
from app.repositories.control_proveedor_op_repository import (
    ControlProveedorOPRepository,
)
from app.repositories.proveedor_repository import ProveedorRepository
from app.repositories.seleccion_proveedor_repository import (
    SeleccionProveedorRepository,
)
from app.schemas.habilitacion_proveedor_op import HabilitacionProveedorOPRead
from app.services.analisis_op import (
    DocumentoNoEsOPError,
    DocumentoOPExpedienteInconsistenteError,
    DocumentoOPNoEncontradoError,
)
from app.services.documentos import DocumentoService
from app.services.expedientes import ExpedienteService


class EvaluarHabilitacionProveedorOPService:
    def __init__(
        self,
        expediente_service: ExpedienteService,
        documento_service: DocumentoService,
        seleccion_repository: SeleccionProveedorRepository,
        control_repository: ControlProveedorOPRepository,
        proveedor_repository: ProveedorRepository,
        contrataciones_service=None,
    ) -> None:
        self._expedientes = expediente_service
        self._documentos = documento_service
        self._selecciones = seleccion_repository
        self._controles = control_repository
        self._proveedores = proveedor_repository
        self._contrataciones = contrataciones_service

    def evaluar(
        self,
        expediente_id: str,
        documento_op_id: str,
    ) -> HabilitacionProveedorOPRead:
        expediente = self._expedientes.obtener(expediente_id)
        documento = self._validar_documento(expediente_id, documento_op_id)
        if getattr(documento, "estado_op", None) == "INVALIDADA":
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.OP_INVALIDADA,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=documento.contratacion_id,
                mensaje="La Liquidación de Pago está invalidada y no puede generar una Disposición.",
                proxima_accion="Incorporar la Liquidación de Pago correcta asociada a su contratación.",
            )
        if (
            getattr(expediente, "tipo_tramite", None) == "FONDO_COMPENSADOR"
            and expediente.solicitud_intervencion_id is None
            and getattr(documento, "contratacion_id", None) is None
        ):
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.CONTRATACION_NO_VERIFICABLE,
                contratacion_id=None,
                mensaje="La Liquidación de Pago todavía no está asociada a una contratación específica.",
                proxima_accion="Asociar la Liquidación de Pago a una contratación vigente del Expediente.",
            )
        if (
            getattr(expediente, "tipo_tramite", None) == "FONDO_COMPENSADOR"
            and getattr(documento, "contratacion_id", None) is not None
            and self._contrataciones is not None
        ):
            return self._evaluar_contratacion(
                expediente_id, documento_op_id, expediente, documento
            )
        solicitud_id = expediente.solicitud_intervencion_id

        if solicitud_id is None:
            return self._resultado(
                expediente_id,
                documento_op_id,
                EstadoHabilitacionProveedorOP.SIN_SOLICITUD_ASOCIADA,
                mensaje="El Expediente no posee una Solicitud asociada.",
                proxima_accion=(
                    "Resolver la asociación administrativa con una Solicitud."
                ),
            )

        seleccion = self._selecciones.obtener_vigente_por_expediente(
            expediente_id
        )
        if seleccion is None:
            return self._resultado(
                expediente_id,
                documento_op_id,
                EstadoHabilitacionProveedorOP.REQUIERE_SELECCION_PROVEEDOR,
                solicitud_id=solicitud_id,
                mensaje=(
                    "La Solicitud no posee una selección de proveedor vigente."
                ),
                proxima_accion=(
                    "Registrar administrativamente al proveedor identificado "
                    "en la Liquidación de Pago y ejecutar un nuevo control."
                ),
            )

        if (
            seleccion.expediente_id != expediente_id
            or seleccion.solicitud_intervencion_id != solicitud_id
        ):
            raise RuntimeError(
                "La selección vigente no corresponde al Expediente."
            )

        ultimo = self._controles.obtener_ultimo_por_documento(documento_op_id)
        if ultimo is None or not self._corresponde_a_seleccion_vigente(
            ultimo,
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            solicitud_id=solicitud_id,
            seleccion_id=seleccion.id_seleccion,
        ):
            return self._resultado(
                expediente_id,
                documento_op_id,
                EstadoHabilitacionProveedorOP.REQUIERE_NUEVO_CONTROL,
                solicitud_id=solicitud_id,
                seleccion_id=seleccion.id_seleccion,
                mensaje=(
                    "No existe un control autoritativo correspondiente a la "
                    "selección actualmente vigente."
                ),
                proxima_accion="Ejecutar un nuevo control para esta Liquidación de Pago.",
            )

        if ultimo.estado == EstadoControlProveedorOP.NO_VERIFICABLE:
            return self._resultado(
                expediente_id,
                documento_op_id,
                EstadoHabilitacionProveedorOP.PROVEEDOR_NO_VERIFICABLE,
                solicitud_id=solicitud_id,
                seleccion_id=seleccion.id_seleccion,
                control_id=ultimo.id_control,
                mensaje=(
                    "La Liquidación de Pago no permite identificar confiablemente al proveedor "
                    "definitivo."
                ),
                proxima_accion=(
                    "Corregir o reemplazar la documentación y ejecutar un "
                    "nuevo control."
                ),
            )

        if ultimo.estado == EstadoControlProveedorOP.CUIT_DIFERENTE:
            proveedor = (
                self._proveedores.obtener_por_cuit(ultimo.cuit_detectado)
                if ultimo.cuit_detectado is not None
                else None
            )
            return self._resultado(
                expediente_id,
                documento_op_id,
                EstadoHabilitacionProveedorOP.REQUIERE_REASIGNACION_PROVEEDOR,
                solicitud_id=solicitud_id,
                seleccion_id=seleccion.id_seleccion,
                control_id=ultimo.id_control,
                proveedor_id=(
                    proveedor.id_proveedor if proveedor is not None else None
                ),
                cuit=ultimo.cuit_detectado,
                razon_social=ultimo.razon_social_detectada,
                en_maestro=proveedor is not None,
                activo=proveedor.activo if proveedor is not None else None,
                mensaje=(
                    "El proveedor identificado en la Liquidación de Pago difiere del "
                    "seleccionado administrativamente."
                ),
                proxima_accion=(
                    "Confirmar el alta o identificación del proveedor de la "
                    "Liquidación de Pago, reemplazar la selección con motivo y ejecutar un "
                    "nuevo control."
                ),
            )

        if ultimo.estado != EstadoControlProveedorOP.COINCIDE:
            raise RuntimeError(
                "El último control posee un estado no contemplado."
            )
        if ultimo.cuit_detectado is None:
            raise RuntimeError(
                "El control COINCIDE no contiene el CUIT documental "
                "obligatorio de la Liquidación de Pago."
            )

        return self._resultado(
            expediente_id,
            documento_op_id,
            EstadoHabilitacionProveedorOP.HABILITADO,
            solicitud_id=solicitud_id,
            seleccion_id=seleccion.id_seleccion,
            control_id=ultimo.id_control,
            proveedor_id=seleccion.proveedor_id,
            cuit=ultimo.cuit_detectado,
            razon_social=ultimo.razon_social_detectada,
            mensaje=(
                "El proveedor identificado en la Liquidación de Pago coincide con la "
                "selección vigente."
            ),
            proxima_accion=None,
        )

    def _validar_documento(
        self,
        expediente_id: str,
        documento_op_id: str,
    ):
        documento = self._documentos.obtener_por_id(documento_op_id)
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

    def _evaluar_contratacion(
        self, expediente_id: str, documento_op_id: str, expediente, documento
    ) -> HabilitacionProveedorOPRead:
        contrato = self._contrataciones.proveedor_contratacion_op(
            expediente_id, documento.contratacion_id
        )
        if contrato is None or contrato.estado_contratacion != "VIGENTE":
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.CONTRATACION_NO_VERIFICABLE,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=documento.contratacion_id,
                mensaje="La contratación vinculada a la Liquidación de Pago no está vigente o no corresponde al Expediente.",
                proxima_accion="Revisar la contratación asociada a esta Liquidación de Pago.",
            )
        if not contrato.proveedor_activo:
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.PROVEEDOR_CONTRATADO_INACTIVO,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                proveedor_id=contrato.proveedor_id,
                cuit=contrato.proveedor_cuit,
                razon_social=contrato.proveedor_razon_social,
                en_maestro=True, activo=False,
                mensaje="El proveedor de la contratación está inactivo en el Maestro de Proveedores.",
                proxima_accion="Regularizar el estado del proveedor por el circuito administrativo vigente.",
            )
        ultimo = self._controles.obtener_ultimo_por_documento(documento_op_id)
        if (
            ultimo is None
            or ultimo.expediente_id != expediente_id
            or ultimo.documento_op_id != documento_op_id
            or ultimo.contratacion_id != contrato.contratacion_id
        ):
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.REQUIERE_NUEVO_CONTROL,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                mensaje="No existe un control de proveedor vigente para la contratación asociada a esta Liquidación de Pago.",
                proxima_accion="Ejecutar el control del proveedor contratado para esta Liquidación de Pago.",
            )
        if documento.estado_op == "INVALIDADA":
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.OP_INVALIDADA,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                control_id=ultimo.id_control,
                mensaje="La Liquidación de Pago está invalidada y no puede habilitarse ni generar una Disposición.",
                proxima_accion="Incorporar la Liquidación de Pago correcta o regularizar la identificación documental.",
            )
        if not documento.numero_op or documento.estado_op != "VIGENTE":
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.PROVEEDOR_NO_VERIFICABLE,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                control_id=ultimo.id_control,
                mensaje="La Liquidación de Pago no tiene número confiable vigente; no puede emitirse una Disposición.",
                proxima_accion="Regularizar el número desde el documento original.",
            )
        if ultimo.estado == EstadoControlProveedorOP.NO_VERIFICABLE:
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.PROVEEDOR_NO_VERIFICABLE,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                control_id=ultimo.id_control,
                mensaje="No se pudo verificar el CUIT de la Liquidación de Pago contra la contratación.",
                proxima_accion="Revisar el documento original y regularizar sus datos.",
            )
        if (
            ultimo.estado == EstadoControlProveedorOP.CUIT_DIFERENTE
            or documento.cuit_op != contrato.proveedor_cuit
            or ultimo.cuit_detectado != contrato.proveedor_cuit
        ):
            return self._resultado(
                expediente_id, documento_op_id,
                EstadoHabilitacionProveedorOP.REQUIERE_REGULARIZACION_OP,
                solicitud_id=expediente.solicitud_intervencion_id,
                contratacion_id=contrato.contratacion_id,
                control_id=ultimo.id_control,
                proveedor_id=contrato.proveedor_id,
                cuit=ultimo.cuit_detectado,
                razon_social=ultimo.razon_social_detectada,
                en_maestro=True, activo=True,
                mensaje="El CUIT de la Liquidación de Pago no coincide con el proveedor de su contratación. La Liquidación de Pago permanece bloqueada.",
                proxima_accion="Desafectar o invalidar la Liquidación de Pago incorrecta y cargar la correspondiente a esta contratación.",
            )
        if ultimo.estado != EstadoControlProveedorOP.COINCIDE:
            raise RuntimeError("El último control contractual tiene un estado no contemplado.")
        return self._resultado(
            expediente_id, documento_op_id,
            EstadoHabilitacionProveedorOP.HABILITADO,
            solicitud_id=expediente.solicitud_intervencion_id,
            contratacion_id=contrato.contratacion_id,
            control_id=ultimo.id_control,
            proveedor_id=contrato.proveedor_id,
            cuit=contrato.proveedor_cuit,
            razon_social=contrato.proveedor_razon_social,
            en_maestro=True, activo=True,
            mensaje="El CUIT de la Liquidación de Pago coincide con el proveedor activo de la contratación asociada.",
            proxima_accion=None,
        )

    @staticmethod
    def _corresponde_a_seleccion_vigente(
        control,
        *,
        expediente_id: str,
        documento_op_id: str,
        solicitud_id: str,
        seleccion_id: str,
    ) -> bool:
        return (
            control.expediente_id == expediente_id
            and control.documento_op_id == documento_op_id
            and control.solicitud_intervencion_id == solicitud_id
            and control.seleccion_proveedor_id == seleccion_id
        )

    @staticmethod
    def _resultado(
        expediente_id: str,
        documento_op_id: str,
        estado: EstadoHabilitacionProveedorOP,
        *,
        solicitud_id: str | None = None,
        seleccion_id: str | None = None,
        contratacion_id: str | None = None,
        control_id: str | None = None,
        proveedor_id: str | None = None,
        cuit: str | None = None,
        razon_social: str | None = None,
        en_maestro: bool | None = None,
        activo: bool | None = None,
        mensaje: str,
        proxima_accion: str | None,
    ) -> HabilitacionProveedorOPRead:
        resultado = HabilitacionProveedorOP(
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            estado=estado,
            solicitud_intervencion_id=solicitud_id,
            seleccion_proveedor_id=seleccion_id,
            contratacion_id=contratacion_id,
            control_proveedor_op_id=control_id,
            proveedor_definitivo_id=proveedor_id,
            proveedor_definitivo_cuit=cuit,
            proveedor_definitivo_razon_social=razon_social,
            proveedor_op_en_maestro=en_maestro,
            proveedor_op_activo=activo,
            mensaje=mensaje,
            proxima_accion=proxima_accion,
        )
        return HabilitacionProveedorOPRead(**asdict(resultado))
