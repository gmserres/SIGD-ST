from datetime import datetime
from decimal import Decimal
import re
from pathlib import Path

from app.application.configuracion_uc.determinar_procedimiento_contratacion import (
    DeterminarProcedimientoContratacion, RangoProcedimientoUCNoEncontradoError,
)
from app.composition.documento import documento_service
from app.domain.configuracion_uc import ConfiguracionUCId
from app.modules.documentos.extractor_datos import extraer_datos_op_desde_pdf
from app.modules.inteligencia.comparador import comparar_total_facturas, importe_comprobante
from app.modules.inteligencia.confiabilidad import calcular_confiabilidad, calcular_prioridad
from app.modules.inteligencia.reglas import diagnosticar_expediente
from app.repositories.configuracion_uc_repository import (
    ConfiguracionUCRepository,
)
from app.schemas.analisis_op import AnalisisOPRead, DocumentoComercialExtraido, RetencionExtraida
from app.schemas.documento import DocumentoRead
from app.composition.expediente import expediente_service
from app.composition.checklist_fisico import checklist_fisico_service
from app.services.evidencias_documentales import obtener_evidencias_documentales


class ConfiguracionUCHistoricaNoEncontradaError(LookupError):
    def __init__(self, configuracion_uc_id: ConfiguracionUCId) -> None:
        self.configuracion_uc_id = configuracion_uc_id
        super().__init__(
            "No existe la Configuración UC histórica asociada "
            f"al expediente: {configuracion_uc_id}."
        )


class ConfiguracionUCNoAsociadaError(ValueError):
    def __init__(self, expediente_id: str) -> None:
        self.expediente_id = expediente_id
        super().__init__(
            "El Expediente todavía no posee una Configuración UC asociada. "
            "Debe ejecutar el análisis explícito para determinarla."
        )


class ContextoUCOPError(ValueError):
    pass


class DocumentoOPNoEncontradoError(LookupError):
    def __init__(self, documento_id: str) -> None:
        self.documento_id = documento_id
        super().__init__(
            f"No existe la Liquidación de Pago solicitada: {documento_id}."
        )


class DocumentoOPExpedienteInconsistenteError(ValueError):
    def __init__(self, documento_id: str, expediente_id: str) -> None:
        self.documento_id = documento_id
        self.expediente_id = expediente_id
        super().__init__(
            "El Documento solicitado no pertenece al Expediente indicado."
        )


class DocumentoNoEsOPError(ValueError):
    def __init__(self, documento_id: str) -> None:
        self.documento_id = documento_id
        super().__init__(
            f"El Documento {documento_id} no es una Liquidación de Pago."
        )


class ArchivoOPNoDisponibleError(FileNotFoundError):
    def __init__(self, documento_id: str) -> None:
        self.documento_id = documento_id
        super().__init__(
            f"El archivo físico de la liquidación {documento_id} no está disponible."
        )


class ArchivoOPNoAnalizableError(ValueError):
    def __init__(self, documento_id: str) -> None:
        self.documento_id = documento_id
        super().__init__(
            f"El archivo de la liquidación {documento_id} no pudo ser analizado."
        )


class AnalisisOPService:
    def __init__(
        self,
        determinar_procedimiento_contratacion: DeterminarProcedimientoContratacion,
        configuracion_uc_repository: ConfiguracionUCRepository,
    ) -> None:
        self._determinar_procedimiento_contratacion = (
            determinar_procedimiento_contratacion
        )
        self._configuracion_uc_repository = configuracion_uc_repository

    def analizar(self, expediente_id: str) -> AnalisisOPRead:
        op = self._seleccionar_primera_op_legacy(expediente_id)
        return self._analizar(
            expediente_id,
            op=op,
            permitir_asociacion=True,
            exigir_documento_analizable=False,
        )

    def reconstruir(self, expediente_id: str) -> AnalisisOPRead:
        op = self._seleccionar_primera_op_legacy(expediente_id)
        return self._analizar(
            expediente_id,
            op=op,
            permitir_asociacion=False,
            exigir_documento_analizable=False,
        )

    def analizar_documento(
        self,
        expediente_id: str,
        documento_op_id: str,
        *,
        diferir_configuracion: bool = False,
    ) -> AnalisisOPRead:
        expediente_service.obtener(expediente_id)
        op = self._obtener_op(expediente_id, documento_op_id)
        return self._analizar(
            expediente_id,
            op=op,
            permitir_asociacion=True,
            exigir_documento_analizable=True,
            diferir_configuracion=diferir_configuracion,
        )

    def reconstruir_documento(
        self,
        expediente_id: str,
        documento_op_id: str,
    ) -> AnalisisOPRead:
        expediente_service.obtener(expediente_id)
        op = self._obtener_op(expediente_id, documento_op_id)
        return self._analizar(
            expediente_id,
            op=op,
            permitir_asociacion=False,
            exigir_documento_analizable=True,
        )

    @staticmethod
    def _fecha_op(valor):
        if valor:
            for formato in ("%d/%m/%Y", "%d-%m-%Y", "%Y-%m-%d"):
                try:
                    return datetime.strptime(valor, formato).date()
                except ValueError:
                    continue
        raise ContextoUCOPError("La fecha de emisión de la liquidación no pudo identificarse inequívocamente.")

    @classmethod
    def _fecha_emision_sicoince(cls, texto):
        valores = re.findall(
            r"(?im)^[ \t]*fecha[ \t]+(?:de[ \t]+)?emisi[oó]n[ \t:.\-]*(?:\r?\n[ \t]*)?(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
            texto,
        )
        fechas = {cls._fecha_op(valor) for valor in valores}
        if len(fechas) != 1:
            raise ContextoUCOPError("La fecha de emisión de la liquidación no pudo identificarse inequívocamente.")
        return fechas.pop()

    @staticmethod
    def _ejercicio_imputacion(texto):
        valores = set(re.findall(
            r"(?im)^[ \t]*ejercicio(?:[ \t]+de[ \t]+imputaci[oó]n|[ \t]+presupuestario)?[ \t:#-]*(?:\r?\n[ \t]*)?([12][0-9]{3})\b",
            texto,
        ))
        return int(valores.pop()) if len(valores) == 1 else None

    def _determinar_contexto_uc(self, texto_op, monto, encuadre):
        fecha = self._fecha_emision_sicoince(texto_op)
        try:
            determinacion = self._determinar_procedimiento_contratacion.ejecutar(fecha=fecha, monto=monto)
        except RangoProcedimientoUCNoEncontradoError as exc:
            raise ContextoUCOPError(str(exc)) from exc
        configuracion, rango = determinacion.configuracion, determinacion.rango
        if configuracion.estado != "VIGENTE":
            raise ContextoUCOPError("No hay una configuración UC aprobada para la fecha de la liquidación.")
        propuesta = dict(procedimiento=rango.procedimiento, articulo=rango.articulo,
                         inciso=rango.inciso, fundamento=rango.referencia_normativa)
        return dict(
            id_configuracion=configuracion.id_configuracion, fecha_op=fecha.isoformat(),
            valor_uc=str(configuracion.valor_uc), cantidad_uc=str(determinacion.cantidad_uc),
            importe_base=str(monto), moneda=configuracion.moneda, resolucion=configuracion.resolucion,
            organismo_emisor=configuracion.organismo_emisor,
            vigencia_desde=configuracion.fecha_inicio_vigencia.isoformat(),
            vigencia_hasta=configuracion.fecha_fin_vigencia.isoformat() if configuracion.fecha_fin_vigencia else None,
            encuadre=encuadre or propuesta, resultado_fecha_op=propuesta,
        )

    def _analizar(
        self,
        expediente_id: str,
        *,
        op: DocumentoRead | None,
        permitir_asociacion: bool,
        exigir_documento_analizable: bool,
        diferir_configuracion: bool = False,
    ) -> AnalisisOPRead:
        expediente = expediente_service.obtener(expediente_id)
        fecha_referencia = expediente.creado.date()
        documentos = documento_service.listar_por_expediente(expediente_id)
        checklist = checklist_fisico_service.obtener(expediente_id)
        if op is None:
            return AnalisisOPRead(
                expediente_id=expediente_id,
                documento_op_id=None,
                modo="ALFA_PDF_TEXTO",
                op_detectada=False,
                proveedor=None,
                cuit=None,
                fondo=None,
                orden_pago=None,
                liquidacion=None,
                fecha_op=None,
                importe_bruto=None,
                importe_neto=None,
                valor_uc=None,
                norma_uc=None,
                cantidad_uc=None,
                procedimiento=None,
                articulo=None,
                inciso=None,
                encuadre_legal=None,
                documentos_comerciales=[],
                retenciones=[],
                validaciones=[],
                advertencias=["No hay una Liquidación de Pago incorporada al expediente."],
                faltantes=["Liquidación de Pago"],
            )

        uc_por_op = getattr(expediente, "ejercicio", None) is not None and bool(getattr(op, "contratacion_id", None))
        if (
            not uc_por_op and not permitir_asociacion
            and expediente.configuracion_uc_id is None
        ):
            raise ConfiguracionUCNoAsociadaError(expediente_id)

        ruta = Path(__file__).resolve().parents[3] / op.ruta
        if exigir_documento_analizable and not ruta.is_file():
            raise ArchivoOPNoDisponibleError(op.id)
        datos = extraer_datos_op_desde_pdf(ruta)

        if exigir_documento_analizable and not datos.texto_extraido:
            raise ArchivoOPNoAnalizableError(op.id)

        if datos.texto_extraido:
            importe_bruto = next(
                (self._decimal_monetario(valor) for valor in (
                    datos.monto_total_facturas,
                    datos.importe_pago,
                    datos.importe_probable,
                ) if valor is not None and self._decimal_monetario(valor) > 0),
                None,
            )
            importe_neto = next(
                (self._decimal_monetario(valor) for valor in (
                    datos.monto_neto_pagar,
                    datos.importe_pago,
                ) if valor is not None and self._decimal_monetario(valor) > 0),
                None,
            )
            determinacion = None
            contexto_uc = None
            ejercicio_imputacion = None
            contradiccion = False
            if uc_por_op and importe_bruto is not None:
                from app.composition.contrataciones import contrataciones_service

                monto, encuadre, contexto_uc, imputacion = contrataciones_service.contexto_normativo_op(
                    expediente_id, op.id, op.contratacion_id,
                )
                ejercicio_imputacion = imputacion or self._ejercicio_imputacion(datos.texto_extraido)
                if contexto_uc is None:
                    if not permitir_asociacion:
                        raise ContextoUCOPError("Analizá esta liquidación para registrar su configuración UC.")
                    contexto_uc = self._determinar_contexto_uc(datos.texto_extraido, monto, encuadre)
                contradiccion = contexto_uc["encuadre"] != contexto_uc["resultado_fecha_op"]
            elif importe_bruto is not None:
                monto = importe_bruto
                if expediente.configuracion_uc_id is not None:
                    configuracion = (
                        self._configuracion_uc_repository.obtener_por_id(
                            expediente.configuracion_uc_id
                        )
                    )
                    if configuracion is None:
                        raise ConfiguracionUCHistoricaNoEncontradaError(
                            expediente.configuracion_uc_id
                        )
                    determinacion = (
                        self._determinar_procedimiento_contratacion
                        .ejecutar_con_configuracion(
                            configuracion=configuracion,
                            monto=monto,
                        )
                    )
                else:
                    determinacion = (
                        self._determinar_procedimiento_contratacion.ejecutar(
                            fecha=fecha_referencia,
                            monto=monto,
                        )
                    )

            documentos_comerciales = [
                DocumentoComercialExtraido(
                    tipo=factura.tipo,
                    letra=factura.letra,
                    numero=factura.numero,
                    fecha=factura.fecha,
                    importe=self._decimal_monetario(factura.importe),
                )
                for factura in datos.facturas
            ]

            retenciones = [
                RetencionExtraida(
                    concepto=ret.concepto,
                    importe=self._decimal_monetario(ret.importe),
                )
                for ret in datos.retenciones
            ]
            importe_total_retenciones = (
                sum(
                    (retencion.importe for retencion in retenciones),
                    Decimal("0.00"),
                )
                if retenciones
                else None
            )

            validaciones = [
                "Liquidación cargada y asociada al expediente.",
                f"Texto extraído del PDF ({datos.paginas} página/s).",
            ]

            evidencias = obtener_evidencias_documentales(
                documentos,
                checklist,
                factura_detectada_en_op=bool(datos.facturas),
            )
            requisitos_documentales = (
                ("factura", "Factura"),
                ("remito_conformidad", "Remito o conformidad firmada"),
                ("cae", "Validación CAE"),
                ("arba", "Certificado Fiscal ARBA"),
                ("arca", "Constancia ARCA"),
            )
            faltantes = [
                descripcion
                for evidencia, descripcion in requisitos_documentales
                if not evidencias[evidencia]
            ]

            if datos.cuit:
                validaciones.append("CUIT detectado en la liquidación.")
            else:
                faltantes.append("CUIT no detectado")

            if datos.proveedor:
                validaciones.append("Proveedor detectado.")
            else:
                faltantes.append("Proveedor no detectado")

            if datos.monto_total_facturas:
                validaciones.append("Monto total de facturas detectado.")
            elif datos.importe_pago:
                validaciones.append("Importe de pago detectado.")
            else:
                faltantes.append("Importe no detectado")

            if datos.monto_neto_pagar:
                validaciones.append("Monto neto a pagar detectado.")

            if datos.facturas:
                suma_facturas = sum(
                    (importe_comprobante(f) for f in datos.facturas),
                    Decimal("0.00"),
                )
                validaciones.append(f"{len(datos.facturas)} factura(s) liquidadas detectadas.")

                if datos.monto_total_facturas is not None:
                    total_facturas_declarado = self._decimal_monetario(
                        datos.monto_total_facturas
                    )
                    diferencia = abs(suma_facturas - total_facturas_declarado)
                    if diferencia <= Decimal("1.00"):
                        validaciones.append("La suma de facturas coincide con el monto total.")
                    else:
                        faltantes.append(f"Revisar diferencia entre facturas y monto total: ${diferencia:,.2f}")

            if datos.retenciones:
                validaciones.append(f"{len(datos.retenciones)} retención(es) detectada(s).")

            if determinacion is not None:
                validaciones.append("UC calculadas desde el monto total detectado.")

            comparacion = comparar_total_facturas(
                total_op=datos.monto_total_facturas,
                facturas=datos.facturas,
            )
            economia_consistente = comparacion.estado == "CONSISTENTE"

            if comparacion.estado == "CONSISTENTE":
                validaciones.append("Comparador documental: Liquidación de Pago y facturas consistentes.")
            elif comparacion.estado == "INCONSISTENTE":
                validaciones.append(f"Comparador documental: diferencia detectada ${comparacion.diferencia:,.2f}.")
                faltantes.append("Revisión contable por diferencia entre la Liquidación de Pago y las facturas")
            else:
                validaciones.append(f"Comparador documental: {comparacion.mensaje}")

            confiabilidad = calcular_confiabilidad(
                op_detectada=True,
                proveedor=datos.proveedor,
                cuit=datos.cuit,
                importe_bruto=importe_bruto,
                importe_neto=importe_neto,
                facturas_detectadas=len(datos.facturas),
                economia_consistente=economia_consistente,
                retenciones_detectadas=len(datos.retenciones),
                faltantes=faltantes,
            )
            prioridad = calcular_prioridad(
                confiabilidad=confiabilidad,
                economia_consistente=economia_consistente,
                faltantes=faltantes,
            )

            validaciones.append(f"Confiabilidad documental: {confiabilidad}%.")
            validaciones.append(f"Prioridad de revisión: {prioridad}.")

            diagnostico = diagnosticar_expediente(
                proveedor=datos.proveedor,
                cuit=datos.cuit,
                importe_bruto=importe_bruto,
                importe_neto=importe_neto,
                facturas_detectadas=len(datos.facturas),
                retenciones_detectadas=len(datos.retenciones),
                faltantes=faltantes,
                economia_consistente=economia_consistente,
            )

            validaciones.append(f"Riesgo administrativo: {diagnostico.riesgo}.")
            validaciones.append(f"Acción sugerida: {diagnostico.accion_sugerida}.")
            validaciones.append(f"Recomendación IA: {diagnostico.recomendacion}")

            advertencias = list(datos.advertencias)
            advertencias.append("Extracción automática inicial. Requiere revisión humana.")

            if (
                not uc_por_op and permitir_asociacion
                and not diferir_configuracion
                and expediente.configuracion_uc_id is None
                and determinacion is not None
            ):
                expediente_service.asociar_configuracion_uc(
                    expediente_id,
                    determinacion.configuracion.id_configuracion,
                )

            if contradiccion:
                advertencias.append("La UC según la fecha de esta Liquidación de Pago produce otro encuadre. Se conserva el procedimiento contractual registrado.")
            resumen_uc = {}
            if contexto_uc:
                encuadre = contexto_uc["encuadre"]
                resumen_uc = dict(
                    valor_uc=Decimal(contexto_uc["valor_uc"]), norma_uc=contexto_uc["resolucion"],
                    cantidad_uc=Decimal(contexto_uc["cantidad_uc"]), procedimiento=encuadre["procedimiento"],
                    articulo=encuadre["articulo"], inciso=encuadre["inciso"], encuadre_legal=encuadre["fundamento"],
                )
            resultado = AnalisisOPRead(
                expediente_id=expediente_id,
                contexto_uc=contexto_uc, ejercicio_imputacion=ejercicio_imputacion,
                configuracion_uc_candidata=(
                    determinacion.configuracion.id_configuracion
                    if not uc_por_op and diferir_configuracion and determinacion is not None else None
                ),
                documento_op_id=getattr(op, "id", None),
                modo="ALFA_PDF_TEXTO",
                op_detectada=True,
                proveedor=datos.proveedor,
                cuit=datos.cuit,
                fondo=datos.fondo or "Fondo Compensador",
                orden_pago=datos.orden_pago,
                liquidacion=datos.liquidacion,
                fecha_op=datos.fecha,
                importe_bruto=importe_bruto,
                importe_neto=importe_neto,
                importe_total_retenciones=importe_total_retenciones,
                valor_uc=(
                    determinacion.valor_uc
                    if determinacion is not None
                    else None
                ),
                norma_uc=(
                    determinacion.rango.referencia_normativa
                    if determinacion is not None
                    else None
                ),
                cantidad_uc=(
                    determinacion.cantidad_uc
                    if determinacion is not None
                    else None
                ),
                procedimiento=(
                    determinacion.rango.procedimiento
                    if determinacion is not None
                    else None
                ),
                articulo=(
                    determinacion.rango.articulo
                    if determinacion is not None
                    else None
                ),
                inciso=(
                    determinacion.rango.inciso
                    if determinacion is not None
                    else None
                ),
                encuadre_legal=(
                    f"{determinacion.rango.articulo} "
                    f"{determinacion.rango.inciso}. "
                    f"{determinacion.rango.referencia_normativa}"
                    if determinacion is not None
                    else None
                ),
                documentos_comerciales=documentos_comerciales,
                retenciones=retenciones,
                validaciones=validaciones,
                advertencias=advertencias,
                faltantes=faltantes,
            )
            return resultado.model_copy(update=resumen_uc)

        return AnalisisOPRead(
            expediente_id=expediente_id,
            documento_op_id=getattr(op, "id", None),
            modo="EXTRACCION_FALLIDA",
            op_detectada=True,
            proveedor=None,
            cuit=None,
            fondo=None,
            orden_pago=None,
            liquidacion=None,
            fecha_op=None,
            importe_bruto=None,
            importe_neto=None,
            valor_uc=None,
            norma_uc=None,
            cantidad_uc=None,
            procedimiento=None,
            articulo=None,
            inciso=None,
            encuadre_legal=None,
            documentos_comerciales=[],
            retenciones=[],
            validaciones=["Liquidación cargada y asociada al expediente."],
            advertencias=[
                "No fue posible leer correctamente el contenido de la Liquidación de Pago."
            ],
            faltantes=["Lectura válida de la Liquidación de Pago"],
        )

    @staticmethod
    def _seleccionar_primera_op_legacy(
        expediente_id: str,
    ) -> DocumentoRead | None:
        documentos = documento_service.listar_por_expediente(expediente_id)
        return next(
            (
                documento
                for documento in documentos
                if documento.tipo.upper() == "OP"
                and getattr(documento, "estado_op", "VIGENTE") != "INVALIDADA"
            ),
            None,
        )

    @staticmethod
    def _decimal_monetario(valor: object) -> Decimal:
        try:
            return Decimal(str(valor)).quantize(Decimal("0.01"))
        except Exception as exc:
            raise ValueError("El importe monetario extraído no es válido.") from exc

    @staticmethod
    def _obtener_op(
        expediente_id: str,
        documento_op_id: str,
    ) -> DocumentoRead:
        documento = documento_service.obtener_por_id(documento_op_id)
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
