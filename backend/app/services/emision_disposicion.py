import re
from dataclasses import asdict, replace
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from typing import Callable
from uuid import uuid4

from app.composition.habilitacion_proveedor_op import (
    evaluar_habilitacion_proveedor_op_service,
)
from app.composition.seleccion_proveedor import seleccion_proveedor_repository
from app.core.settings import STORAGE_DIR
from app.domain.disposicion import Disposicion, normalizar_numero_disposicion
from app.infrastructure.database.repositories.expediente_postgres_repository import verificar_ejercicio_numero
from app.domain.habilitacion_proveedor_op import EstadoHabilitacionProveedorOP
from app.repositories.emitir_disposicion_persistence import (
    EmitirDisposicionPersistence,
)
from app.schemas.disposicion import DisposicionEmitidaRead, TextoBorradorConfirmado
from app.schemas.expediente import ExpedienteRead
from app.services.disposiciones import BorradorDisposicionObsoletoError
from app.services.disposicion_docx import ComprobantesWordInconsistentesError
from app.modules.inteligencia.comparador import comparar_total_facturas
from app.services.template_engine import formatear_moneda
from app.services.habilitacion_disposicion import (
    EvaluadorHabilitacionDisposicion,
    HabilitacionDisposicion,
)


def _eliminar_docx_generado(ruta: Path) -> None:
    try:
        ruta.unlink(missing_ok=True)
    except OSError:
        pass


class EmisionDisposicionError(ValueError):
    def __init__(self, detalle: HabilitacionDisposicion | str) -> None:
        if isinstance(detalle, HabilitacionDisposicion):
            self.habilitacion = detalle
            mensaje = " | ".join(
                motivo.descripcion for motivo in detalle.motivos
            )
        else:
            self.habilitacion = None
            mensaje = detalle
        super().__init__(mensaje)


class EmisionDisposicionLegacyDeshabilitadaError(EmisionDisposicionError):
    def __init__(self) -> None:
        super().__init__(
            "La emisión global de Disposición por Expediente está "
            "deshabilitada. Seleccioná una Liquidación de Pago."
        )


class EmisionProveedorOPNoHabilitadoError(ValueError):
    def __init__(self, habilitacion) -> None:
        self.habilitacion = habilitacion
        super().__init__(habilitacion.mensaje)


class EmisionDisposicionService:
    def __init__(
        self,
        evaluador_habilitacion: EvaluadorHabilitacionDisposicion,
        disposicion_service,
        disposicion_docx_service,
        persistence: EmitirDisposicionPersistence,
        now: Callable[[], datetime] = datetime.now,
    ) -> None:
        self._evaluador_habilitacion = evaluador_habilitacion
        self._borradores = disposicion_service
        self._docx = disposicion_docx_service
        self._persistence = persistence
        self._now = now

    def emitir(
        self,
        expediente_id: str,
        documento_op_id: str | None = None,
        numero_disposicion: str | None = None,
        *,
        texto_confirmado: TextoBorradorConfirmado | None = None,
        version_borrador: int | None = None,
    ) -> DisposicionEmitidaRead | ExpedienteRead:
        if documento_op_id is None and numero_disposicion is None:
            raise EmisionDisposicionLegacyDeshabilitadaError()
        if documento_op_id is None or numero_disposicion is None:
            raise TypeError(
                "documento_op_id y numero_disposicion son obligatorios."
            )
        numero = normalizar_numero_disposicion(numero_disposicion)
        if not numero:
            raise EmisionDisposicionError(
                "El número de Disposición es obligatorio."
            )

        habilitacion_general, contexto = (
            self._evaluador_habilitacion.evaluar_para_emision_documento(
                expediente_id, documento_op_id
            )
        )
        if not habilitacion_general.habilitada:
            raise EmisionDisposicionError(habilitacion_general)

        habilitacion = evaluar_habilitacion_proveedor_op_service.evaluar(
            expediente_id, documento_op_id
        )
        if habilitacion.estado != EstadoHabilitacionProveedorOP.HABILITADO:
            raise EmisionProveedorOPNoHabilitadoError(habilitacion)

        borrador = self._borradores.obtener_exportable(
            expediente_id, documento_op_id
        )
        version_persistida = getattr(borrador, "version", None)
        if isinstance(version_persistida, int) and (
            version_borrador != version_persistida or texto_confirmado is None
        ):
            raise EmisionDisposicionError("Confirmá el texto y la versión vigente del borrador antes de emitir.")
        if not self._mismo_contexto(borrador, habilitacion):
            raise BorradorDisposicionObsoletoError(documento_op_id)
        if texto_confirmado is not None and any(
            getattr(borrador, campo) != valor
            for campo, valor in texto_confirmado.model_dump().items()
        ):
            raise EmisionDisposicionError(
                "El texto guardado cambió desde la última revisión. Volvé a revisar y guardar el borrador antes de emitir."
            )

        proveedor_presentacion = (
            habilitacion.proveedor_definitivo_razon_social
        )
        if proveedor_presentacion is None:
            seleccion = seleccion_proveedor_repository.obtener_por_id(
                habilitacion.seleccion_proveedor_id
            )
            if (
                seleccion is None
                or seleccion.id_seleccion
                != habilitacion.seleccion_proveedor_id
                or seleccion.expediente_id != expediente_id
            ):
                raise BorradorDisposicionObsoletoError(documento_op_id)
            proveedor_presentacion = seleccion.proveedor_razon_social

        analisis = contexto.analisis_op
        contexto_uc = getattr(analisis, "contexto_uc", None)
        if isinstance(contexto_uc, dict):
            if not (borrador.ejercicio and borrador.ejercicio_imputacion and borrador.fecha_disposicion):
                raise EmisionDisposicionError("Confirmá el ejercicio, la fecha y la imputación presupuestaria de la liquidación.")
            imputacion_documental = getattr(analisis, "ejercicio_imputacion", None)
            if imputacion_documental is not None and borrador.ejercicio_imputacion != imputacion_documental:
                raise EmisionDisposicionError("La imputación del borrador debe coincidir con la informada por la liquidación.")
            try:
                verificar_ejercicio_numero(numero, borrador.ejercicio)
            except ValueError as exc:
                raise EmisionDisposicionError(str(exc)) from exc
            articulo_cuatro = re.search(r"(?m)^ARTÍCULO 4°[^\n]*", borrador.dispone)
            if not articulo_cuatro or f"Ejercicio Año **{borrador.ejercicio_imputacion}**" not in articulo_cuatro[0]:
                raise EmisionDisposicionError("El artículo 4° debe coincidir con el ejercicio de imputación confirmado.")
        else:
            contexto_uc = None
        comprobantes = getattr(analisis, "documentos_comerciales", None)
        if comprobantes is not None:
            comparacion = comparar_total_facturas(
                total_op=analisis.importe_bruto, facturas=comprobantes, tolerancia=Decimal("0.00")
            )
            if comparacion.estado != "CONSISTENTE":
                raise EmisionDisposicionError(
                    f"El total de comprobantes ({formatear_moneda(comparacion.total_facturas)}) no coincide "
                    f"con el importe bruto de la liquidación ({formatear_moneda(comparacion.total_op)}). "
                    "Revise los comprobantes de la Liquidación de Pago antes de emitir."
                )

        id_disposicion = str(uuid4())
        ruta_generada: Path | None = None

        def preparar_documento(acto: Disposicion) -> Disposicion:
            nonlocal ruta_generada
            try:
                word = self._docx.generar_docx_definitivo(
                    expediente_id, documento_op_id, id_disposicion, numero, borrador,
                    importe_bruto=analisis.importe_bruto,
                )
            except ComprobantesWordInconsistentesError as exc:
                raise EmisionDisposicionError(str(exc)) from exc
            except OSError as exc:
                raise EmisionDisposicionError(
                    "No se pudo guardar el documento Word. Reintentá antes de emitir."
                ) from exc
            ruta_generada = word.ruta.resolve()
            try:
                ruta_docx = ruta_generada.relative_to(
                    STORAGE_DIR.resolve()
                ).as_posix()
            except ValueError as exc:
                raise EmisionDisposicionError(
                    "El DOCX fue generado fuera del almacenamiento permitido."
                ) from exc

            return replace(acto, texto_emitido=word.texto, ruta_docx=ruta_docx)

        expediente = contexto.expediente
        disposicion = Disposicion(
            id_disposicion=id_disposicion,
            expediente_id=expediente_id,
            configuracion_uc_id=contexto_uc["id_configuracion"] if contexto_uc else expediente.configuracion_uc_id,
            ejercicio=borrador.ejercicio if contexto_uc else None,
            ejercicio_imputacion=borrador.ejercicio_imputacion if contexto_uc else None,
            fecha_disposicion=borrador.fecha_disposicion if contexto_uc else None,
            contexto_uc=contexto_uc,
            numero_disposicion=numero,
            fecha_emision=self._now(),
            fondo_interviniente=(
                contexto.fondo_interviniente
                or (
                    contexto.decision.fondo_interviniente
                    if contexto.decision is not None else expediente.tipo_tramite
                )
                or ""
            ).strip(),
            numero_op=contexto.numero_liquidacion,
            numero_liquidacion=contexto.numero_liquidacion,
            proveedor=proveedor_presentacion,
            cuit=habilitacion.proveedor_definitivo_cuit,
            importe=Decimal(str(analisis.importe_bruto)),
            objeto=expediente.objeto,
            establecimiento=expediente.establecimiento,
            valor_uc_aplicado=Decimal(str(analisis.valor_uc)),
            cantidad_uc=Decimal(str(analisis.cantidad_uc)),
            procedimiento_contratacion=analisis.procedimiento,
            norma_uc=analisis.norma_uc,
            texto_emitido=borrador.dispone or expediente.objeto,
            ruta_docx=f"{id_disposicion}.docx",
            documento_op_id=documento_op_id,
            control_proveedor_op_id=habilitacion.control_proveedor_op_id,
            seleccion_proveedor_id=habilitacion.seleccion_proveedor_id,
            contratacion_id=getattr(habilitacion, "contratacion_id", None),
            proveedor_definitivo_id=habilitacion.proveedor_definitivo_id,
            proveedor_definitivo_cuit=(
                habilitacion.proveedor_definitivo_cuit
            ),
            proveedor_definitivo_razon_social=(
                habilitacion.proveedor_definitivo_razon_social
            ),
        )
        try:
            opciones = {}
            if isinstance(version_persistida, int):
                opciones = {
                    "version_borrador": version_persistida,
                    "verificar_origen": lambda: self._borradores.obtener_exportable(expediente_id, documento_op_id),
                }
            guardada = self._persistence.emitir(
                disposicion, expediente_id, preparar_documento=preparar_documento, **opciones,
            )
        except Exception:
            if ruta_generada is not None:
                _eliminar_docx_generado(ruta_generada)
            raise
        return DisposicionEmitidaRead(**asdict(guardada))

    def emitir_legacy(self, expediente_id: str) -> ExpedienteRead:
        raise EmisionDisposicionLegacyDeshabilitadaError()

    @staticmethod
    def _mismo_contexto(borrador, habilitacion) -> bool:
        return all((
            borrador.documento_op_id == habilitacion.documento_op_id,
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
        ))
