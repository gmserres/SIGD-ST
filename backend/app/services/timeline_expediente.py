from datetime import date, datetime, time, timezone, tzinfo
import json
import re
from zoneinfo import ZoneInfo

from app.repositories.timeline_expediente_repository import (
    FuentesTimelineExpediente,
    TimelineExpedienteRepository,
)
from app.schemas.timeline_expediente import EventoTimelineExpedienteRead


PRIORIDAD_EVENTO = {
    "EXPEDIENTE_CREADO": 10,
    "DOCUMENTO_INCORPORADO": 20,
    "OP_INCORPORADA": 21,
    "CHECKLIST_FISICO_REGISTRADO": 30,
    "VALIDACION_ADMINISTRATIVA": 40,
    "VALIDACION_ADMINISTRATIVA_INVALIDADA": 41,
    "PROVEEDOR_SELECCIONADO": 50,
    "PROVEEDOR_REEMPLAZADO": 51,
    "CONTROL_PROVEEDOR_OP": 60,
    "DISPOSICION_EMITIDA": 70,
    "DISPOSICION_FORMALIZADA": 71,
    "EXPEDIENTE_CERRADO": 80,
    "EXPEDIENTE_REABIERTO": 85,
    "EXPEDIENTE_DESISTIDO": 81,
    "EXPEDIENTE_ARCHIVADO": 90,
    "OP_INVALIDADA": 22,
    "ACTUACION_ADMINISTRATIVA": 95,
}
ZONA_ARGENTINA = ZoneInfo("America/Argentina/Buenos_Aires")


def clave_orden_cronologico(
    *,
    fecha_hora: datetime,
    precision_diaria: bool,
    prioridad: int,
    entidad_origen: str,
    entidad_origen_id: str,
):
    fecha_administrativa = fecha_hora.date()
    if fecha_hora.tzinfo is None:
        fecha_hora = fecha_hora.replace(tzinfo=ZONA_ARGENTINA)
    fecha_hora = fecha_hora.astimezone(timezone.utc).replace(tzinfo=None)
    return (
        fecha_administrativa if precision_diaria else fecha_hora.date(),
        1 if precision_diaria else 0,
        fecha_hora.time(),
        prioridad,
        entidad_origen,
        entidad_origen_id,
    )


ACCION_A_TIPO_TIMELINE = {
    "EXPEDIENTE_CREADO": "EXPEDIENTE_CREADO",
    "EXPEDIENTE_VALIDADO": "VALIDACION_ADMINISTRATIVA",
    "VALIDACION_ADMINISTRATIVA": "VALIDACION_ADMINISTRATIVA",
    "CONTROL_PROVEEDOR_OP": "CONTROL_PROVEEDOR_OP",
    "CONTROL_PROVEEDOR_OP_REGISTRADO": "CONTROL_PROVEEDOR_OP",
    "OP_CARGADA": "OP_INCORPORADA",
    "DOCUMENTO_CARGADO": "DOCUMENTO_INCORPORADO",
    "CHECKLIST_FISICO_REGISTRADO": "CHECKLIST_FISICO_REGISTRADO",
    "EXPEDIENTE_VALIDADO_CON_OBSERVACIONES": "VALIDACION_ADMINISTRATIVA",
    "VALIDACION_INVALIDADA": "VALIDACION_ADMINISTRATIVA_INVALIDADA",
    "DISPOSICION_EMITIDA": "DISPOSICION_EMITIDA",
    "DISPOSICION_GENERADA": "DISPOSICION_EMITIDA",
    "DISPOSICION_FORMALIZADA": "DISPOSICION_FORMALIZADA",
    "EXPEDIENTE_CERRADO": "EXPEDIENTE_CERRADO",
    "EXPEDIENTE_REABIERTO": "EXPEDIENTE_REABIERTO",
    "EXPEDIENTE_DESISTIDO": "EXPEDIENTE_DESISTIDO",
    "EXPEDIENTE_ARCHIVADO": "EXPEDIENTE_ARCHIVADO",
    "OP_INVALIDADA": "OP_INVALIDADA",
}

TITULOS_HISTORIAL = {
    "CONTRATACION_CREADA": "Contratación creada",
    "CONTRATACION_MODIFICADA": "Contratación modificada",
    "DATOS_ADMINISTRATIVOS_ACTUALIZADOS": "Datos administrativos actualizados",
    "BORRADOR_DISPOSICION_GENERADO": "Borrador de disposición generado",
    "BORRADOR_DISPOSICION_ACTUALIZADO": "Borrador de disposición actualizado",
    "BORRADOR_DISPOSICION_REGENERADO": "Borrador de disposición regenerado",
    "PLANTILLA_APLICADA": "Plantilla aplicada",
    "OP_CARGADA": "Liquidación de Pago incorporada",
    "OP_INVALIDADA": "Liquidación de Pago invalidada",
    "CONTROL_PROVEEDOR_OP": "Control administrativo del proveedor registrado",
    "CONTROL_PROVEEDOR_OP_REGISTRADO": "Control administrativo del proveedor registrado",
    "ANALISIS_OP_BLOQUEADO": "Análisis de Liquidación de Pago bloqueado",
    "ANALISIS_OP_FALLIDO": "Análisis de Liquidación de Pago fallido",
    "EXPEDIENTE_VALIDADO": "Expediente validado",
    "EXPEDIENTE_VALIDADO_CON_OBSERVACIONES": "Expediente validado con observaciones",
    "VALIDACION_INVALIDADA": "Validación administrativa invalidada",
    "OP_ANALIZADA_IA": "Liquidación de Pago analizada",
    "OP_IDENTIFICACION_REGULARIZADA": "Identificación de la Liquidación de Pago regularizada",
    "OP_ASOCIACION_CONTRACTUAL_REGULARIZADA": "Asociación contractual de la Liquidación de Pago regularizada",
    "EXPEDIENTE_ACTUALIZADO": "Expediente actualizado",
    "EXPEDIENTE_CERRADO": "Expediente cerrado",
    "EXPEDIENTE_ARCHIVADO": "Expediente archivado",
    "CHECKLIST_FISICO_REGISTRADO": "Checklist físico registrado",
    "DISPOSICION_DOCX_GENERADA": "Disposición exportada a Word",
}


class ExpedienteTimelineInexistenteError(LookupError):
    pass


class TimelineExpedienteService:
    def __init__(self, repository: TimelineExpedienteRepository) -> None:
        self._repository = repository

    def obtener(
        self,
        expediente_id: str,
    ) -> list[EventoTimelineExpedienteRead]:
        fuentes = self._repository.obtener_fuentes(expediente_id)
        if fuentes is None:
            raise ExpedienteTimelineInexistenteError(expediente_id)
        eventos = self._reconstruir(fuentes)
        return sorted(eventos, key=self._clave_orden)

    def _reconstruir(
        self,
        fuentes: FuentesTimelineExpediente,
    ) -> list[EventoTimelineExpedienteRead]:
        expediente = fuentes.expediente
        eventos = [
            EventoTimelineExpedienteRead(
                tipo="EXPEDIENTE_CREADO",
                fecha_hora=expediente.creado,
                titulo="Expediente creado",
                descripcion=expediente.numero_interno,
                entidad_origen="EXPEDIENTE",
                entidad_origen_id=expediente.id,
            )
        ]

        for documento in fuentes.documentos:
            es_op = documento.tipo.upper() == "OP"
            documento_id = self._documento_id(documento.secuencia)
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo=(
                        "OP_INCORPORADA"
                        if es_op
                        else "DOCUMENTO_INCORPORADO"
                    ),
                    fecha_hora=documento.fecha_carga,
                    titulo=(
                        "Liquidación de Pago incorporada"
                        if es_op
                        else "Documento incorporado"
                    ),
                    descripcion=documento.nombre_archivo,
                    entidad_origen="DOCUMENTO",
                    entidad_origen_id=documento_id,
                    documento_op_id=documento_id if es_op else None,
                    metadatos={"tipo_documento": documento.tipo},
                )
            )
            if es_op and getattr(documento, "estado_op", "VIGENTE") == "INVALIDADA":
                documento_id = self._documento_id(documento.secuencia)
                eventos.append(
                    EventoTimelineExpedienteRead(
                        tipo="OP_INVALIDADA",
                        fecha_hora=(
                            getattr(documento, "invalidada_en", None)
                            or documento.fecha_carga
                        ).replace(tzinfo=timezone.utc)
                        if getattr(documento, "invalidada_en", None)
                        else documento.fecha_carga,
                        titulo="Liquidación de Pago invalidada",
                        descripcion=getattr(documento, "motivo_invalidacion_op", None),
                        usuario=(
                            fuentes.usuarios.get(getattr(documento, "invalidada_por", None))
                            if getattr(documento, "invalidada_por", None) else None
                        ),
                        entidad_origen="DOCUMENTO",
                        entidad_origen_id=documento_id,
                        documento_op_id=documento_id,
                        metadatos={"estado": "INVALIDADA"},
                    )
                )

        if fuentes.checklist is not None:
            checklist = fuentes.checklist
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="CHECKLIST_FISICO_REGISTRADO",
                    fecha_hora=checklist.fecha_registro,
                    titulo="Checklist físico registrado",
                    descripcion=checklist.observaciones,
                    usuario=fuentes.usuarios.get(checklist.usuario, checklist.usuario),
                    entidad_origen="CHECKLIST_FISICO",
                    entidad_origen_id=str(checklist.id),
                    metadatos={
                        "factura": checklist.factura,
                        "remito_conformidad": checklist.remito_conformidad,
                        "cae": checklist.cae,
                        "arca": checklist.arca,
                        "arba": checklist.arba,
                    },
                )
            )

        for validacion in fuentes.validaciones:
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="VALIDACION_ADMINISTRATIVA",
                    fecha_hora=validacion.fecha_validacion,
                    titulo="Validación administrativa",
                    descripcion=(
                        validacion.motivo_observacion
                        or validacion.resultado.replace("_", " ").title()
                    ),
                    usuario=fuentes.usuarios.get(validacion.usuario, validacion.usuario),
                    entidad_origen="VALIDACION_ADMINISTRATIVA",
                    entidad_origen_id=str(validacion.id),
                    metadatos={
                        "resultado": validacion.resultado,
                        "vigente": validacion.fecha_invalidacion is None,
                    },
                )
            )
            if validacion.fecha_invalidacion is not None:
                eventos.append(
                    EventoTimelineExpedienteRead(
                        tipo="VALIDACION_ADMINISTRATIVA_INVALIDADA",
                        fecha_hora=validacion.fecha_invalidacion,
                        titulo="Validación administrativa invalidada",
                        descripcion=validacion.motivo_invalidacion,
                        usuario=fuentes.usuarios.get(
                            validacion.usuario_invalidacion,
                            validacion.usuario_invalidacion,
                        ),
                        entidad_origen="VALIDACION_ADMINISTRATIVA",
                        entidad_origen_id=str(validacion.id),
                    )
                )

        seleccion_anterior = None
        for seleccion in fuentes.selecciones:
            reemplazo = seleccion.motivo_reemplazo is not None
            descripcion = (
                f"{seleccion.proveedor_razon_social} — CUIT "
                f"{seleccion.proveedor_cuit}"
            )
            metadatos: dict[str, str | bool | None] = {
                "proveedor_id": seleccion.proveedor_id,
                "proveedor_cuit": seleccion.proveedor_cuit,
                "proveedor_razon_social": (
                    seleccion.proveedor_razon_social
                ),
                "vigente": seleccion.vigente,
                "motivo_reemplazo": seleccion.motivo_reemplazo,
            }
            if reemplazo and seleccion_anterior is not None:
                metadatos["proveedor_anterior"] = (
                    seleccion_anterior.proveedor_razon_social
                )
                descripcion += (
                    ". Reemplazó a "
                    f"{seleccion_anterior.proveedor_razon_social}: "
                    f"{seleccion.motivo_reemplazo}"
                )
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo=(
                        "PROVEEDOR_REEMPLAZADO"
                        if reemplazo
                        else "PROVEEDOR_SELECCIONADO"
                    ),
                    fecha_hora=seleccion.fecha_seleccion,
                    titulo=(
                        "Proveedor reemplazado"
                        if reemplazo
                        else "Proveedor seleccionado"
                    ),
                    descripcion=descripcion,
                    usuario=fuentes.usuarios.get(
                        seleccion.seleccionado_por, seleccion.seleccionado_por
                    ),
                    entidad_origen="SELECCION_PROVEEDOR",
                    entidad_origen_id=seleccion.id_seleccion,
                    metadatos=metadatos,
                )
            )
            seleccion_anterior = seleccion

        for control in fuentes.controles:
            documento_op_id = self._documento_id(
                control.documento_secuencia
            )
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="CONTROL_PROVEEDOR_OP",
                    fecha_hora=control.fecha_control,
                    titulo="Control Proveedor ↔ Liquidación",
                    descripcion=(
                        f"{control.estado}. Seleccionado: "
                        f"{control.proveedor_razon_social_seleccionada}. "
                        "Detectado en la liquidación: "
                        f"{control.razon_social_detectada or 'no informado'}."
                    ),
                    entidad_origen="CONTROL_PROVEEDOR_OP",
                    entidad_origen_id=control.id_control,
                    documento_op_id=documento_op_id,
                    metadatos={
                        "resultado": control.estado,
                        "seleccion_proveedor_id": (
                            control.seleccion_proveedor_id
                        ),
                        "cuit_seleccionado": (
                            control.proveedor_cuit_seleccionado
                        ),
                        "cuit_detectado": control.cuit_detectado,
                    },
                )
            )

        for disposicion in fuentes.disposiciones:
            documento_op_id = (
                self._documento_id(disposicion.documento_op_secuencia)
                if disposicion.documento_op_secuencia is not None
                else None
            )
            legacy = documento_op_id is None
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="DISPOSICION_EMITIDA",
                    fecha_hora=disposicion.fecha_emision,
                    titulo=(
                        "Disposición histórica emitida"
                        if legacy
                        else "Disposición emitida"
                    ),
                    descripcion=(
                        f"N.º {disposicion.numero_disposicion} — "
                        f"{disposicion.proveedor}"
                    ),
                    entidad_origen="DISPOSICION",
                    entidad_origen_id=disposicion.id_disposicion,
                    documento_op_id=documento_op_id,
                    metadatos={
                        "numero_disposicion": (
                            disposicion.numero_disposicion
                        ),
                        "numero_op": disposicion.numero_op,
                        "legacy": legacy,
                    },
                )
            )
            if disposicion.registrado_formalizacion_en is not None:
                eventos.append(
                    EventoTimelineExpedienteRead(
                        tipo="DISPOSICION_FORMALIZADA",
                        fecha_hora=(
                            disposicion.registrado_formalizacion_en
                        ),
                        titulo="Disposición formalizada",
                        descripcion=(
                            f"N.º {disposicion.numero_disposicion}"
                        ),
                        usuario=(
                            disposicion.usuario_registro_formalizacion
                        ),
                        entidad_origen="DISPOSICION",
                        entidad_origen_id=disposicion.id_disposicion,
                        documento_op_id=documento_op_id,
                    )
                )

        formalizaciones_persistidas = any(
            disposicion.registrado_formalizacion_en is not None
            for disposicion in fuentes.disposiciones
        )
        if (
            expediente.fecha_firma is not None
            and not formalizaciones_persistidas
            and len(fuentes.disposiciones) == 1
        ):
            disposicion = fuentes.disposiciones[0]
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="DISPOSICION_FORMALIZADA",
                    fecha_hora=self._fecha_como_datetime(
                        expediente.fecha_firma
                    ),
                    titulo="Formalización histórica registrada",
                    descripcion=f"N.º {disposicion.numero_disposicion}",
                    usuario=expediente.usuario_registro_firma,
                    entidad_origen="DISPOSICION",
                    entidad_origen_id=disposicion.id_disposicion,
                    metadatos={
                        "legacy": True,
                        "precision_fecha": "DIA",
                    },
                )
            )

        self._agregar_finalizacion(eventos, fuentes)
        self._agregar_historial_persistido(eventos, fuentes)
        numeros_op = {
            self._documento_id(doc.secuencia): getattr(doc, "numero_op", None)
            for doc in fuentes.documentos if doc.tipo.upper() == "OP"
        }
        for evento in eventos:
            evento.metadatos.setdefault("origen_historial", "RECONSTRUIDO")
            if evento.documento_op_id in numeros_op:
                evento.metadatos["numero_op"] = numeros_op[evento.documento_op_id]
            if evento.metadatos.get("precision_fecha") == "DIA":
                continue
            if evento.fecha_hora.tzinfo is None:
                evento.fecha_hora = evento.fecha_hora.replace(tzinfo=ZONA_ARGENTINA)
        return eventos

    def _agregar_historial_persistido(
        self,
        eventos: list[EventoTimelineExpedienteRead],
        fuentes: FuentesTimelineExpediente,
    ) -> None:
        emparejados: set[int] = set()
        reconstruidos = tuple(eventos)
        documentos_op = {
            self._documento_id(doc.secuencia)
            for doc in fuentes.documentos if doc.tipo.upper() == "OP"
        }
        for registro in fuentes.historial:
            tipo = ACCION_A_TIPO_TIMELINE.get(
                registro.accion, "ACTUACION_ADMINISTRATIVA"
            )
            secuencia = getattr(registro, "documento_op_secuencia", None)
            documento = registro.documento_op_id or (
                self._documento_id(secuencia) if secuencia is not None else None
            )
            origen = registro.entidad_tipo
            if origen == "VALIDACION":
                origen = "VALIDACION_ADMINISTRATIVA"
            entidad = registro.entidad_id
            if entidad in (None, "None") and origen == "DOCUMENTO":
                entidad = documento
            candidatos = []
            for indice, evento in enumerate(reconstruidos):
                if indice in emparejados or evento.tipo != tipo or tipo == "ACTUACION_ADMINISTRATIVA":
                    continue
                if origen is not None and evento.entidad_origen != origen:
                    continue
                if documento is not None and (evento.documento_op_id or evento.entidad_origen_id) != documento:
                    continue
                distancia = self._distancia_temporal_segundos(evento.fecha_hora, registro.registrado_en)
                if entidad in (None, "None"):
                    # Los IDs autogenerados faltaban en algunos eventos históricos.
                    if tipo not in {"VALIDACION_ADMINISTRATIVA", "CHECKLIST_FISICO_REGISTRADO"} or distancia > 1:
                        continue
                elif entidad != evento.entidad_origen_id:
                    continue
                if tipo in {"EXPEDIENTE_CERRADO", "EXPEDIENTE_DESISTIDO"} and distancia > 1:
                    continue
                if tipo == "EXPEDIENTE_ARCHIVADO" and not self._misma_fecha_administrativa(
                    evento.fecha_hora, registro.registrado_en
                ):
                    continue
                candidatos.append((indice, evento))
            evento_existente = None
            if len(candidatos) == 1:
                indice, evento_existente = candidatos[0]
                emparejados.add(indice)
            registro_utc = self._a_utc(registro.registrado_en, timezone.utc)
            if evento_existente is not None:
                if registro.usuario_id or not evento_existente.usuario:
                    evento_existente.usuario = registro.usuario
                evento_existente.metadatos.update({
                    "accion": registro.accion,
                    "historial_id": registro.id,
                    "usuario_id": registro.usuario_id,
                    "registrado_en": registro_utc.isoformat(),
                    "origen_historial": "FUSIONADO",
                })
                if tipo == "EXPEDIENTE_ARCHIVADO":
                    evento_existente.fecha_hora = registro_utc
                    evento_existente.metadatos.pop("precision_fecha", None)
                if registro.detalle and not evento_existente.descripcion:
                    evento_existente.descripcion = registro.detalle
                if registro.fecha_administrativa is not None:
                    evento_existente.metadatos["fecha_administrativa"] = (
                        registro.fecha_administrativa.isoformat()
                    )
                continue
            titulo = (
                "Expediente reabierto"
                if registro.accion == "EXPEDIENTE_REABIERTO"
                else registro.accion.replace("_", " ").title()
            )
            titulo = TITULOS_HISTORIAL.get(registro.accion, titulo)
            descripcion = registro.detalle or registro.motivo
            if descripcion:
                descripcion = descripcion.replace("Borrador de Disposición Nº None", "Borrador de disposición sin numerar")
                # Compatibilidad de presentación de los eventos previos a la FK documental.
                referencia = re.match(r"Documento(?: OP)?:? (DOC-\d+)\b", descripcion)
                if documento is None and referencia and referencia[1] in documentos_op:
                    documento = referencia[1]
                if referencia and documento == referencia[1]:
                    descripcion = descripcion[referencia.end():].strip(" |") or None
            metadatos = {
                "accion": registro.accion,
                "usuario_id": registro.usuario_id,
                "motivo": registro.motivo,
                "historial_id": registro.id,
                "registrado_en": registro_utc.isoformat(),
                "origen_historial": "PERSISTIDO",
                "fecha_administrativa": (
                    registro.fecha_administrativa.isoformat()
                    if registro.fecha_administrativa else None
                ),
            }
            if registro.accion == "EXPEDIENTE_REABIERTO" and registro.detalle:
                try:
                    detalle_reapertura = json.loads(registro.detalle)
                    cierre = detalle_reapertura.get("cierre_anterior", {})
                    descripcion = (
                        f"Motivo: {registro.motivo}. Cierre anterior: "
                        f"{cierre.get('fecha', 'fecha no disponible')} por "
                        f"{cierre.get('usuario', 'usuario no disponible')}. "
                        f"Estado de retorno: {detalle_reapertura.get('estado_retorno', 'no disponible')}."
                    )
                    metadatos.update({
                        "cierre_anterior_evento_id": cierre.get("evento_historial_id"),
                        "cierre_anterior_fecha": cierre.get("fecha"),
                        "cierre_anterior_usuario": cierre.get("usuario"),
                        "estado_retorno": detalle_reapertura.get("estado_retorno"),
                    })
                except (TypeError, ValueError):
                    pass
            evento = EventoTimelineExpedienteRead(
                tipo=tipo,
                fecha_hora=(
                    registro.registrado_en.replace(tzinfo=timezone.utc)
                    if registro.registrado_en.tzinfo is None
                    else registro.registrado_en
                ),
                titulo=titulo,
                descripcion=descripcion,
                usuario=registro.usuario,
                entidad_origen=registro.entidad_tipo or "HISTORIAL",
                entidad_origen_id=entidad if entidad not in (None, "None") else registro.id,
                documento_op_id=documento if documento in documentos_op else registro.documento_op_id,
                metadatos=metadatos,
            )
            eventos.append(evento)

    @staticmethod
    def _a_utc(fecha_hora: datetime, zona_horaria_ingenua: tzinfo) -> datetime:
        if fecha_hora.tzinfo is None:
            fecha_hora = fecha_hora.replace(tzinfo=zona_horaria_ingenua)
        return fecha_hora.astimezone(timezone.utc)

    @classmethod
    def _distancia_temporal_segundos(
        cls,
        fecha_evento: datetime,
        fecha_historial: datetime,
    ) -> float:
        # Los eventos de dominio con hora ingenua se interpretan en Argentina;
        # registrado_en se persiste como UTC ingenuo en HistorialService.
        evento_utc = cls._a_utc(fecha_evento, ZONA_ARGENTINA)
        historial_utc = cls._a_utc(fecha_historial, timezone.utc)
        return abs((evento_utc - historial_utc).total_seconds())

    @classmethod
    def _misma_fecha_administrativa(
        cls,
        fecha_evento: datetime,
        fecha_historial: datetime,
    ) -> bool:
        evento_local = cls._a_utc(fecha_evento, ZONA_ARGENTINA).astimezone(
            ZONA_ARGENTINA
        )
        historial_local = cls._a_utc(fecha_historial, timezone.utc).astimezone(
            ZONA_ARGENTINA
        )
        return evento_local.date() == historial_local.date()

    def _agregar_finalizacion(
        self,
        eventos: list[EventoTimelineExpedienteRead],
        fuentes: FuentesTimelineExpediente,
    ) -> None:
        expediente = fuentes.expediente
        if expediente.registrado_cierre_en is not None:
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="EXPEDIENTE_CERRADO",
                    fecha_hora=expediente.registrado_cierre_en,
                    titulo="Expediente cerrado",
                    usuario=expediente.usuario_registro_cierre,
                    entidad_origen="EXPEDIENTE",
                    entidad_origen_id=expediente.id,
                )
            )
        if expediente.registrado_desistimiento_en is not None:
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="EXPEDIENTE_DESISTIDO",
                    fecha_hora=expediente.registrado_desistimiento_en,
                    titulo="Expediente desistido",
                    descripcion=expediente.motivo_desistimiento,
                    usuario=expediente.usuario_registro_desistimiento,
                    entidad_origen="EXPEDIENTE",
                    entidad_origen_id=expediente.id,
                )
            )
        if expediente.fecha_archivo is not None:
            if expediente.fecha_cierre is not None:
                procedencia = "CERRADO"
            elif expediente.fecha_desistimiento is not None:
                procedencia = "DESISTIDO"
            else:
                procedencia = "LEGACY_NO_DETERMINADA"
            eventos.append(
                EventoTimelineExpedienteRead(
                    tipo="EXPEDIENTE_ARCHIVADO",
                    fecha_hora=self._fecha_como_datetime(
                        expediente.fecha_archivo
                    ),
                    titulo="Expediente archivado",
                    descripcion=(
                        "Archivo histórico; la procedencia no consta."
                        if procedencia == "LEGACY_NO_DETERMINADA"
                        else f"Procedencia: {procedencia}."
                    ),
                    usuario=expediente.usuario_registro_archivo,
                    entidad_origen="EXPEDIENTE",
                    entidad_origen_id=expediente.id,
                    metadatos={
                        "procedencia": procedencia,
                        "precision_fecha": "DIA",
                    },
                )
            )

    @staticmethod
    def _fecha_como_datetime(valor: date) -> datetime:
        return datetime.combine(valor, time.min)

    @staticmethod
    def _documento_id(secuencia: int) -> str:
        return f"DOC-{secuencia:06d}"

    @staticmethod
    def _clave_orden(evento: EventoTimelineExpedienteRead):
        fecha_sin_hora = evento.metadatos.get("precision_fecha") == "DIA"
        return clave_orden_cronologico(
            fecha_hora=evento.fecha_hora,
            precision_diaria=fecha_sin_hora,
            prioridad=PRIORIDAD_EVENTO[evento.tipo],
            entidad_origen=evento.entidad_origen,
            entidad_origen_id=evento.entidad_origen_id,
        )
