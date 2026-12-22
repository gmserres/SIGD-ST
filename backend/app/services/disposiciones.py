
from datetime import date, datetime
from hashlib import sha256
import json
from decimal import Decimal
from pathlib import Path
import re

from app.modules.documentos.extractor_datos import extraer_datos_op_desde_pdf
from app.modules.inteligencia.comparador import importe_comprobante
from app.schemas.disposicion import DisposicionRead, DisposicionUpdate
from app.composition.analisis_op import analisis_op_service
from app.composition.habilitacion_proveedor_op import (
    evaluar_habilitacion_proveedor_op_service,
)
from app.composition.documento import documento_service
from app.composition.contrataciones import contrataciones_service
from app.composition.expediente import expediente_service
from app.composition.checklist_fisico import checklist_fisico_service
from app.composition.validacion import validacion_service
from app.composition.seleccion_proveedor import (
    seleccion_proveedor_repository,
)
from app.domain.habilitacion_proveedor_op import (
    EstadoHabilitacionProveedorOP,
)
from app.domain.finalizacion_expediente import (
    ESTADOS_TERMINALES_ORDINARIOS,
    ExpedienteTerminalError,
)
from app.services.analisis_op import (
    DocumentoNoEsOPError,
    DocumentoOPExpedienteInconsistenteError,
    DocumentoOPNoEncontradoError,
)
from app.services.control_proveedor_op_service import (
    AnalisisOPDocumentoInconsistenteError,
)
from app.services.historial import historial_service
from app.core.settings import get_database_url
from app.core.plantillas_documentales import PLANTILLA_TEXTO_FC, VERSION_TEXTO_FC
from app.domain.disposicion import normalizar_numero_disposicion
from app.infrastructure.database.repositories.borrador_disposicion_postgres import PostgresBorradorDisposicionRepository
from app.infrastructure.database.session import crear_fabrica_sesiones, crear_motor
from app.repositories.borrador_disposicion_repository import ConflictoBorradorDisposicionError
from app.services.parametros import parametros_institucionales_service
from app.infrastructure.database.repositories.expediente_postgres_repository import verificar_ejercicio_numero
from app.services.template_engine import (
    dividir_disposicion,
    formatear_moneda,
    formatear_numero,
    numero_a_letras,
    template_engine,
)


class BorradorDisposicionNoHabilitadoError(ValueError):
    def __init__(self, habilitacion) -> None:
        self.estado = habilitacion.estado
        self.mensaje = habilitacion.mensaje
        self.proxima_accion = habilitacion.proxima_accion
        self.documento_op_id = habilitacion.documento_op_id
        super().__init__(self.mensaje)


class BorradorDisposicionLegacyDeshabilitadoError(ValueError):
    def __init__(self) -> None:
        super().__init__(
            "El borrador global de Disposición por Expediente está "
            "deshabilitado. Seleccioná una Liquidación de Pago."
        )


class BorradorDisposicionObsoletoError(ValueError):
    def __init__(self, documento_op_id: str) -> None:
        self.documento_op_id = documento_op_id
        self.mensaje = "Cambiaron los datos de origen del borrador. Revisalo y regeneralo antes de emitir."
        super().__init__(self.mensaje)


class DisposicionOPNoEncontradaError(LookupError):
    pass


class DisposicionOPAmbiguaError(ValueError):
    pass


class DisposicionService:
    def __init__(self, repositorio=None) -> None:
        self._repositorio = repositorio
        self._borradores: dict[tuple[str, str], DisposicionRead] = {}
        self._plantilla_fc = PLANTILLA_TEXTO_FC
        self._plantilla_version = VERSION_TEXTO_FC

    def generar_borrador(
        self,
        expediente_id: str,
        documento_op_id: str,
        *,
        regenerar: bool = False,
        version: int | None = None,
        confirmar_reemplazo: bool = False,
    ) -> DisposicionRead:
        self._asegurar_mutable(expediente_id)
        habilitacion = self._evaluar_habilitacion(
            expediente_id, documento_op_id
        )
        anterior = self._recuperar(expediente_id, documento_op_id)
        if anterior is not None and not regenerar:
            return self._estado_vigente(anterior, habilitacion)
        if self._repositorio is not None and anterior is not None:
            if anterior.version != version:
                raise ConflictoBorradorDisposicionError("Indicá la versión vigente del borrador para regenerarlo.")
            if anterior.modificado_manualmente and not confirmar_reemplazo:
                raise ConflictoBorradorDisposicionError("Confirmá el reemplazo de las modificaciones manuales.")
        borrador = self._preparar_borrador(expediente_id, documento_op_id, habilitacion, anterior)
        if self._repositorio is not None:
            if anterior is not None:
                borrador.numero_disposicion = anterior.numero_disposicion
            return self._repositorio.guardar(
                borrador, version=version,
                accion="BORRADOR_DISPOSICION_REGENERADO" if anterior else "BORRADOR_DISPOSICION_GENERADO",
            )
        self._borradores[(expediente_id, documento_op_id)] = borrador
        historial_service.registrar(expediente_id, "PLANTILLA_APLICADA", documento_op_id=documento_op_id)
        historial_service.registrar(expediente_id, "BORRADOR_DISPOSICION_GENERADO", documento_op_id=documento_op_id)
        return borrador

    def _preparar_borrador(self, expediente_id, documento_op_id, habilitacion, anterior=None):
        analisis = analisis_op_service.reconstruir_documento(
            expediente_id, documento_op_id
        )
        if analisis.documento_op_id != documento_op_id:
            raise AnalisisOPDocumentoInconsistenteError(
                documento_op_id, analisis.documento_op_id
            )
        if not analisis.op_detectada or analisis.modo == "EXTRACCION_FALLIDA":
            raise ValueError(
                "La Liquidación de Pago fue incorporada al expediente, pero no fue "
                "posible extraer la información necesaria para generar la "
                "disposición."
            )

        expediente = expediente_service.obtener(expediente_id)
        validacion_vigente = validacion_service.obtener_vigente(expediente_id)
        validado_observado = (
            validacion_vigente is not None
            and validacion_vigente.resultado
            == "VALIDADA_CON_OBSERVACIONES"
        )
        checklist = checklist_fisico_service.obtener(expediente_id)
        checklist_fisico = checklist is not None
        datos_op, numero_liquidacion = self._datos_op_documento(
            expediente_id, documento_op_id
        )
        proveedor_presentacion = (
            habilitacion.proveedor_definitivo_razon_social
        )
        if proveedor_presentacion is None:
            seleccion = self._obtener_seleccion_habilitante(
                habilitacion.seleccion_proveedor_id,
                expediente_id,
            )
            proveedor_presentacion = seleccion.proveedor_razon_social

        contratacion_id = getattr(habilitacion, "contratacion_id", None)
        concepto_pago = (
            contrataciones_service.objeto_contratacion(expediente_id, contratacion_id)
            if contratacion_id else expediente.objeto
        )
        contexto_uc = getattr(analisis, "contexto_uc", None)
        parametros = parametros_institucionales_service.obtener() if contexto_uc else None
        ejercicio = (getattr(anterior, "ejercicio", None) or parametros.ejercicio) if parametros else None
        fecha_disposicion = (
            getattr(anterior, "fecha_disposicion", None) or date.fromisoformat(contexto_uc["fecha_op"])
        ) if contexto_uc else None
        imputacion = getattr(analisis, "ejercicio_imputacion", None) or getattr(anterior, "ejercicio_imputacion", None)
        plantilla = template_engine.cargar(self._plantilla_fc)
        variables = self._construir_variables(
            expediente,
            analisis,
            datos_op,
            proveedor=proveedor_presentacion,
            cuit=habilitacion.proveedor_definitivo_cuit,
            concepto_pago=concepto_pago, parametros=parametros, fecha_disposicion=fecha_disposicion,
            imputacion=imputacion,
            numero_liquidacion=numero_liquidacion,
        )
        render = template_engine.renderizar(plantilla, variables)
        visto, considerando, dispone = dividir_disposicion(render.contenido)
        variables_origen = dict(variables)
        # El formato de presentación no cambia la identidad del proveedor ni la vigencia del borrador.
        variables_origen["CUIT"] = habilitacion.proveedor_definitivo_cuit or analisis.cuit or "CUIT PENDIENTE"
        if not analisis.fecha_op:
            variables_origen.pop("FECHA", None)
        huella = sha256(json.dumps(
            [
                plantilla, variables_origen, checklist_fisico, getattr(checklist, "fecha", None),
                validado_observado, getattr(validacion_vigente, "id", None),
                getattr(validacion_vigente, "fecha_validacion", None),
                getattr(expediente, "configuracion_uc_id", None), str(analisis.valor_uc),
            ],
            sort_keys=True, ensure_ascii=False, default=str,
        ).encode("utf-8")).hexdigest()

        numero = None
        observaciones = [
            "Borrador generado con motor de plantillas institucionales.",
            f"Plantilla: {self._plantilla_version}.",
            f"Variables reemplazadas: {len(render.variables_usadas) - len(render.variables_faltantes)} de {len(render.variables_usadas)}.",
        ]
        if render.variables_faltantes:
            observaciones.append("Variables pendientes: " + ", ".join(render.variables_faltantes))
        if contexto_uc:
            observaciones.extend(getattr(analisis, "advertencias", []) or [])
            if imputacion is None:
                observaciones.append("Confirmá el ejercicio de imputación presupuestaria de la Liquidación de Pago antes de emitir.")
            if len({a for a in (ejercicio, imputacion, getattr(expediente, "ejercicio", None)) if a is not None}) > 1:
                observaciones.append("El expediente, la disposición o la imputación corresponden a ejercicios diferentes.")
        if checklist_fisico:
            observaciones.append("La documentación física fue acreditada mediante checklist de validación.")
        if validado_observado:
            observaciones.append("El expediente fue validado con observaciones. Revisar el historial antes de emitir.")

        ahora = datetime.now()
        return DisposicionRead(
            expediente_id=expediente_id,
            documento_op_id=documento_op_id,
            control_proveedor_op_id=habilitacion.control_proveedor_op_id,
            seleccion_proveedor_id=habilitacion.seleccion_proveedor_id,
            contratacion_id=contratacion_id,
            proveedor_definitivo_id=habilitacion.proveedor_definitivo_id,
            proveedor_definitivo_cuit=(
                habilitacion.proveedor_definitivo_cuit
            ),
            proveedor_definitivo_razon_social=(
                habilitacion.proveedor_definitivo_razon_social
            ),
            estado_habilitacion_actual=habilitacion.estado,
            obsoleto=False,
            numero_disposicion=numero, ejercicio=ejercicio, fecha_disposicion=fecha_disposicion,
            ejercicio_imputacion=imputacion,
            estado="BORRADOR_PLANTILLA",
            visto=visto,
            considerando=considerando,
            dispone=dispone,
            observaciones_ia=observaciones,
            creado=ahora,
            actualizado=ahora,
            huella_origen=huella,
        )

    def actualizar_borrador(
        self,
        expediente_id: str,
        documento_op_id: str,
        data: DisposicionUpdate,
    ) -> DisposicionRead:
        self._asegurar_mutable(expediente_id)
        borrador = self.obtener_exportable(expediente_id, documento_op_id)
        cambios = data.model_dump(exclude_unset=True, exclude={"version"})
        if "numero_disposicion" in cambios and cambios["numero_disposicion"]:
            cambios["numero_disposicion"] = normalizar_numero_disposicion(cambios["numero_disposicion"])
        if any(cambios.get(campo, "") is None for campo in ("visto", "considerando", "dispone")):
            raise ValueError("Las secciones del borrador no pueden ser nulas.")
        campos_contexto = {"ejercicio", "ejercicio_imputacion", "fecha_disposicion"}
        if any(campo in cambios and cambios[campo] is None for campo in campos_contexto):
            raise ValueError("La fecha y los ejercicios informados no pueden quedar vacíos.")
        cambios = {campo: valor for campo, valor in cambios.items() if getattr(borrador, campo) != valor}
        candidato = borrador.model_copy(update=cambios)
        verificar_ejercicio_numero(candidato.numero_disposicion or "", candidato.ejercicio)
        if campos_contexto & cambios.keys():
            habilitacion = self._evaluar_habilitacion(expediente_id, documento_op_id)
            plantilla = self._preparar_borrador(expediente_id, documento_op_id, habilitacion, candidato)
            if plantilla.ejercicio_imputacion != candidato.ejercicio_imputacion:
                raise ValueError("El ejercicio de imputación debe coincidir con el informado por la liquidación.")
            if "fecha_disposicion" in cambios:
                linea, separador, resto = candidato.visto.partition("\n")
                linea_actualizada = plantilla.visto.split("\n", 1)[0]
                if re.search(r"\d{1,2} de \w+ de \d{4}\.?$", linea.strip(), re.IGNORECASE):
                    cambios["visto"] = linea_actualizada + separador + resto
                else:
                    cambios["visto"] = linea_actualizada + "\n" + candidato.visto
            if "ejercicio_imputacion" in cambios:
                dispone, cantidad = re.subn(
                    r"(Ejercicio Año \*\*)(?:[0-9]{4}|pendiente de confirmar)(\*\*)",
                    lambda hallado: f"{hallado[1]}{candidato.ejercicio_imputacion}{hallado[2]}",
                    candidato.dispone,
                )
                if cantidad != 1:
                    raise ValueError("El artículo 4° necesita una única referencia al ejercicio de imputación.")
                cambios["dispone"] = dispone
            cambios["huella_origen"] = plantilla.huella_origen
            cambios["observaciones_ia"] = plantilla.observaciones_ia
        if self._repositorio is not None:
            if data.version != borrador.version:
                raise ConflictoBorradorDisposicionError("Indicá la versión vigente del borrador para guardar.")
            if not cambios:
                return borrador
            return self._repositorio.guardar(
                borrador.model_copy(update={
                    **cambios,
                    "modificado_manualmente": borrador.modificado_manualmente or any(
                        campo in cambios for campo in ("visto", "considerando", "dispone")
                    ),
                }),
                version=data.version, accion="BORRADOR_DISPOSICION_ACTUALIZADO",
            )
        actualizado = borrador.model_copy(
            update={
                **cambios,
                "actualizado": datetime.now(),
            }
        )
        self._borradores[(expediente_id, documento_op_id)] = actualizado
        historial_service.registrar(
            expediente_id,
            "BORRADOR_DISPOSICION_ACTUALIZADO",
            detalle=f"Documento OP: {documento_op_id}",
            documento_op_id=documento_op_id,
        )
        return actualizado

    def obtener_borrador(
        self, expediente_id: str, documento_op_id: str
    ) -> DisposicionRead:
        borrador = self.consultar_borrador(expediente_id, documento_op_id)
        if borrador is None:
            if self._repositorio is not None:
                raise DisposicionOPNoEncontradaError("Todavía no se generó un borrador para esta Liquidación de Pago.")
            self._asegurar_mutable(expediente_id)
            return self.generar_borrador(expediente_id, documento_op_id)
        return borrador

    def consultar_borrador(
        self, expediente_id: str, documento_op_id: str
    ) -> DisposicionRead | None:
        """Recupera el borrador sin crearlo por efecto lateral."""
        borrador = self._recuperar(expediente_id, documento_op_id)
        if borrador is None:
            return None
        if borrador.estado == "EMITIDO":
            return borrador
        habilitacion = evaluar_habilitacion_proveedor_op_service.evaluar(
            expediente_id, documento_op_id
        )
        return self._estado_vigente(borrador, habilitacion)

    def _recuperar(self, expediente_id, documento_op_id):
        if self._repositorio is not None:
            return self._repositorio.obtener(expediente_id, documento_op_id)
        return self._borradores.get((expediente_id, documento_op_id))

    def _estado_vigente(self, borrador, habilitacion):
        vigente = self._con_estado_actual(borrador, habilitacion)
        if self._repositorio is None or vigente.obsoleto or vigente.estado == "EMITIDO":
            return vigente
        try:
            actual = self._preparar_borrador(borrador.expediente_id, borrador.documento_op_id, habilitacion, borrador)
        except (ValueError, LookupError, OSError):
            return vigente.model_copy(update={"obsoleto": True})
        return vigente.model_copy(update={"obsoleto": vigente.huella_origen != actual.huella_origen})

    def obtener_exportable(
        self, expediente_id: str, documento_op_id: str
    ) -> DisposicionRead:
        borrador = self.obtener_borrador(expediente_id, documento_op_id)
        if borrador.estado == "EMITIDO":
            raise ConflictoBorradorDisposicionError("El borrador ya fue emitido.")
        if borrador.obsoleto:
            raise BorradorDisposicionObsoletoError(documento_op_id)
        return borrador

    def generar_borrador_legacy(
        self, expediente_id: str, *, regenerar: bool = False
    ) -> DisposicionRead:
        raise BorradorDisposicionLegacyDeshabilitadoError()

    def actualizar_borrador_legacy(
        self, expediente_id: str, data: DisposicionUpdate
    ) -> DisposicionRead:
        raise BorradorDisposicionLegacyDeshabilitadoError()

    def obtener(self, expediente_id: str) -> DisposicionRead:
        documento_op_id = self.resolver_documento_op_legacy(expediente_id)
        return self.obtener_borrador(expediente_id, documento_op_id)

    def resolver_documento_op_legacy(self, expediente_id: str) -> str:
        documentos_op = [
            documento
            for documento in documento_service.listar_por_expediente(
                expediente_id
            )
            if documento.tipo.upper() == "OP"
        ]
        if not documentos_op:
            raise DisposicionOPNoEncontradaError(expediente_id)
        if len(documentos_op) > 1:
            raise DisposicionOPAmbiguaError(expediente_id)
        return documentos_op[0].id

    def _datos_op_documento(
        self, expediente_id: str, documento_op_id: str
    ):
        documento = documento_service.obtener_por_id(documento_op_id)
        if documento is None:
            raise DocumentoOPNoEncontradoError(documento_op_id)
        if documento.expediente_id != expediente_id:
            raise DocumentoOPExpedienteInconsistenteError(
                documento_op_id, expediente_id
            )
        if documento.tipo.upper() != "OP":
            raise DocumentoNoEsOPError(documento_op_id)
        ruta = Path(__file__).resolve().parents[3] / documento.ruta
        datos = extraer_datos_op_desde_pdf(ruta) if ruta.exists() else None
        return datos, documento.numero_op

    def _construir_variables(
        self,
        expediente,
        analisis,
        datos_op,
        *,
        proveedor: str | None = None,
        cuit: str | None = None,
        concepto_pago: str | None = None,
        parametros=None, fecha_disposicion=None, imputacion=None, numero_liquidacion=None,
    ) -> dict[str, str]:
        importe_bruto = analisis.importe_bruto
        fecha = self._fecha_larga(fecha_disposicion.strftime("%d/%m/%Y") if fecha_disposicion else analisis.fecha_op)
        ejercicio = str(imputacion or "pendiente de confirmar")
        localidad = parametros.localidad if parametros else "Miramar"
        distrito = parametros.distrito if parametros else "General Alvarado"
        facturas = datos_op.facturas if datos_op else analisis.documentos_comerciales
        retenciones = datos_op.retenciones if datos_op else analisis.retenciones
        texto_op = datos_op.texto_extraido if datos_op else ""
        forma_pago = self._extraer_por_etiqueta(texto_op, "Forma de Pago")
        cbu = self._extraer_por_etiqueta(texto_op, "Número de CBU", "Numero de CBU", "CBU")
        establecimientos = expediente.establecimiento or "establecimientos pendientes de completar"
        varios = len(re.split(r"[;\n]+|\s+[ye]\s+|,\s*(?=\D)", establecimientos.strip(), flags=re.IGNORECASE)) > 1
        comprobantes = [self._codigo_factura(factura) for factura in facturas]
        cantidad_facturas = sum(codigo.startswith("FAC[") for codigo in comprobantes)
        solo_facturas_y_notas = cantidad_facturas and all(
            codigo.startswith(("FAC[", "NC[", "ND[")) for codigo in comprobantes
        )
        if solo_facturas_y_notas:
            referencia_comprobantes = "la factura" if cantidad_facturas == 1 else "las facturas"
            referencia_tabla = "la siguiente factura" if cantidad_facturas == 1 else "las siguientes facturas"
        else:
            referencia_comprobantes = "el comprobante" if len(facturas) == 1 else "los comprobantes"
            referencia_tabla = "el siguiente comprobante" if len(facturas) == 1 else "los siguientes comprobantes"
        fondo = (datos_op.fondo if datos_op and datos_op.fondo else analisis.fondo) or "FONDO COMPENSADOR"
        fondo = fondo.upper()
        articulo_dr = " ".join(
            valor
            for valor in (analisis.articulo, analisis.inciso)
            if valor
        ) or "artículo pendiente de parametrización"

        cuit_documental = cuit or analisis.cuit or "CUIT PENDIENTE"
        if re.fullmatch(r"[0-9]{11}", cuit_documental):
            cuit_documental = f"{cuit_documental[:2]}-{cuit_documental[2:10]}-{cuit_documental[10:]}"
        return {
            "FECHA": fecha,
            "LIQUIDACION": (
                numero_liquidacion or "Liquidación pendiente"
            ),
            "ID_SUNA": expediente.id_suna or "ID SUNA pendiente",
            "EXPEDIENTE": expediente.numero_interno,
            "DISPOSICION": "____/____",
            "PROVEEDOR": (
                proveedor
                if proveedor is not None
                else analisis.proveedor or "PROVEEDOR PENDIENTE"
            ),
            "CUIT": cuit_documental,
            "IMPORTE": formatear_moneda(importe_bruto),
            "IMPORTE_LETRAS": numero_a_letras(importe_bruto),
            "UC": formatear_numero(analisis.cantidad_uc, 2),
            "NORMA_UC": analisis.norma_uc or "norma pendiente de parametrización",
            "TABLA_FACTURAS": self._tabla_facturas(facturas),
            "CONCEPTO_PAGO": (concepto_pago or "").strip() or "concepto pendiente de completar",
            "ESTABLECIMIENTOS": establecimientos,
            "REFERENCIA_ESTABLECIMIENTOS": "los siguientes establecimientos educativos" if varios else "el siguiente establecimiento educativo",
            "REFERENCIA_ESTABLECIMIENTOS_ART1": "los establecimientos educativos" if varios else "el establecimiento educativo",
            "REFERENCIA_COMPROBANTES": referencia_tabla,
            "REFERENCIA_COMPROBANTES_ART1": referencia_comprobantes,
            "ARTICULO_DR": articulo_dr,
            "PROCEDIMIENTO": analisis.procedimiento or "procedimiento pendiente",
            "TABLA_DETALLE_OP": self._tabla_detalle_op(
                importe_bruto, retenciones, analisis.importe_neto, forma_pago, cbu,
                total_label=(
                    "Monto total de factura:" if cantidad_facturas == 1
                    else "Monto total de facturas:" if cantidad_facturas > 1
                    else "Importe bruto:"
                ),
            ),
            "FONDO": fondo,
            "EJERCICIO": ejercicio,
            "LOCALIDAD": localidad,
            "DISTRITO": distrito,
        }

    def _tabla_facturas(self, facturas) -> str:
        if not facturas:
            return "| Comprobante | Fecha | Importe |\n| --- | --- | ---: |\n| Comprobante pendiente | Fecha pendiente | Importe pendiente |"
        filas = ["| Comprobante | Fecha | Importe |", "| --- | --- | ---: |"]
        total = Decimal("0.00")
        for factura in facturas:
            codigo = self._codigo_factura(factura)
            importe = importe_comprobante(factura)
            total += importe
            monto = ("-" if importe < 0 else "") + formatear_moneda(abs(importe))
            filas.append(f"| {codigo} | {factura.fecha} | {monto} |")
        monto_total = ("-" if total < 0 else "") + formatear_moneda(abs(total))
        filas.append(f"| **TOTAL** | | **{monto_total}** |")
        return "\n".join(filas)

    def _tabla_detalle_op(self, importe_bruto, retenciones, importe_neto, forma_pago: str | None, cbu: str | None, *, total_label: str) -> str:
        filas = ["| Concepto | Detalle |", "| --- | ---: |"]
        filas.append(f"| {total_label} | {formatear_moneda(importe_bruto)} |")
        for retencion in retenciones:
            filas.append(f"| {retencion.concepto.rstrip(':')}: | {formatear_moneda(retencion.importe)} |")
        filas.append(f"| **Monto neto a pagar:** | **{formatear_moneda(importe_neto)}** |")
        if forma_pago:
            filas.append(f"| Forma de pago: | {forma_pago} |")
        if cbu and self._cbu_valido(cbu):
            filas.append(f"| Número de CBU: | {re.sub(r'[ -]', '', cbu)} |")
        return "\n".join(filas)

    @staticmethod
    def _cbu_valido(cbu: str) -> bool:
        digitos = re.sub(r"[ -]", "", cbu)
        if not re.fullmatch(r"[0-9]{22}", digitos) or set(digitos) == {"0"}:
            return False
        for bloque, pesos in ((digitos[:8], (7, 1, 3, 9, 7, 1, 3)),
                             (digitos[8:], (3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3))):
            if -sum(int(n) * peso for n, peso in zip(bloque[:-1], pesos)) % 10 != int(bloque[-1]):
                return False
        return True

    def _codigo_factura(self, factura) -> str:
        letra = getattr(factura, "letra", "") or ""
        numero = getattr(factura, "numero", "") or ""
        if re.match(r"^(?:FAC|NC|ND)\[", numero):
            return numero
        tipo = getattr(factura, "tipo", "").casefold()
        prefijo = "NC" if tipo in {"nc", "nota de crédito", "nota de credito"} else "ND" if tipo in {"nd", "nota de débito", "nota de debito"} else "FAC"
        return f"{prefijo}[{letra}]{numero}" if letra else numero

    def _fecha_larga(self, fecha: str | None) -> str:
        if not fecha:
            
            hoy = datetime.now()
            meses = [
                "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
                "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
            ]
            return f"{hoy.day} de {meses[hoy.month]} de {hoy.year}"
        partes = re.split(r"[/-]", fecha)
        if len(partes) != 3:
            return fecha
        dia = int(partes[0])
        mes = int(partes[1])
        anio = partes[2]
        meses = [
            "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
            "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
        ]
        return f"{dia} de {meses[mes]} de {anio}"

    def _ejercicio(self, fecha: str | None) -> str:
        if fecha:
            partes = re.split(r"[/-]", fecha)
            if len(partes) == 3:
                return partes[2]
        return str(datetime.now().year)

    def _articulo_dr(self, procedimiento: str | None) -> str:
        if procedimiento == "Factura Conformada":
            return "18 inc. C"
        return "artículo pendiente de parametrización"

    def _extraer_por_etiqueta(self, texto: str, *etiquetas: str) -> str | None:
        if not texto:
            return None
        alternativas = "|".join(re.escape(etiqueta).replace(r"\ ", r"[ \t]+") for etiqueta in etiquetas)
        patron = rf"^[ \t]*(?:{alternativas})(?=[ \t:.\-]|$)[ \t:.\-]*([^\r\n]*)"
        match = re.search(patron, texto, flags=re.IGNORECASE | re.MULTILINE)
        if not match:
            return None
        valor = re.sub(r"\s+", " ", match.group(1)).strip(" .:-")
        return valor[:120] if valor else None

    @staticmethod
    def _evaluar_habilitacion(expediente_id: str, documento_op_id: str):
        habilitacion = evaluar_habilitacion_proveedor_op_service.evaluar(
            expediente_id, documento_op_id
        )
        if habilitacion.estado != EstadoHabilitacionProveedorOP.HABILITADO:
            raise BorradorDisposicionNoHabilitadoError(habilitacion)
        return habilitacion

    @staticmethod
    def _asegurar_mutable(expediente_id: str) -> None:
        expediente = expediente_service.obtener(expediente_id)
        estado = getattr(expediente, "estado", None)
        valor_estado = getattr(estado, "value", estado)
        if valor_estado in ESTADOS_TERMINALES_ORDINARIOS:
            raise ExpedienteTerminalError(
                expediente_id, valor_estado
            )

    @staticmethod
    def _obtener_seleccion_habilitante(
        seleccion_proveedor_id: str | None,
        expediente_id: str,
    ):
        if seleccion_proveedor_id is None:
            raise RuntimeError(
                "La habilitación no identifica la selección de proveedor."
            )
        seleccion = seleccion_proveedor_repository.obtener_por_id(
            seleccion_proveedor_id
        )
        if (
            seleccion is None
            or seleccion.id_seleccion != seleccion_proveedor_id
        ):
            raise RuntimeError(
                "No se encontró la selección de proveedor habilitante."
            )
        if seleccion.expediente_id != expediente_id:
            raise RuntimeError(
                "La selección habilitante no pertenece al Expediente."
            )
        return seleccion

    @staticmethod
    def _con_estado_actual(borrador: DisposicionRead, habilitacion):
        habilitado = (
            habilitacion.estado
            == EstadoHabilitacionProveedorOP.HABILITADO
        )
        mismo_contexto = habilitado and all(
            (
                borrador.control_proveedor_op_id
                == habilitacion.control_proveedor_op_id,
                borrador.seleccion_proveedor_id
                == habilitacion.seleccion_proveedor_id,
                getattr(borrador, "contratacion_id", None)
                == getattr(habilitacion, "contratacion_id", None),
                borrador.proveedor_definitivo_id
                == habilitacion.proveedor_definitivo_id,
                borrador.proveedor_definitivo_cuit
                == habilitacion.proveedor_definitivo_cuit,
                borrador.proveedor_definitivo_razon_social
                == habilitacion.proveedor_definitivo_razon_social,
            )
        )
        return borrador.model_copy(
            update={
                "estado_habilitacion_actual": habilitacion.estado,
                "obsoleto": not mismo_contexto,
            }
        )


disposicion_service = DisposicionService(
    PostgresBorradorDisposicionRepository(crear_fabrica_sesiones(crear_motor(get_database_url())))
)
