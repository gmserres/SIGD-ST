from collections import Counter
from datetime import datetime, timezone
from heapq import nsmallest
from unicodedata import normalize, combining

from sqlalchemy import String, cast, func, select
from sqlalchemy.orm import Session

from app.domain.estados import EstadoExpediente
from app.domain.liquidacion_pago import normalizar_liquidacion
from app.infrastructure.database.models.decision_administrativa_model import DecisionAdministrativaModel as Decision
from app.infrastructure.database.models.disposicion_model import DisposicionModel as Disposicion
from app.infrastructure.database.models.documento_model import DocumentoModel as Documento
from app.infrastructure.database.models.expediente_model import ExpedienteModel as Expediente
from app.infrastructure.database.models.historial_expediente_model import HistorialExpedienteModel as Historial
from app.infrastructure.database.models.solicitud_intervencion_model import SolicitudIntervencionModel as Solicitud
from app.schemas.expediente import ExpedienteRead
from app.schemas.mesa_control import ActividadMesa, AlertaMesa, IndicadorMesa, MesaControlRead, OrdenMesa, TrabajoMesa
from app.schemas.proxima_accion_expediente import CodigoProximaAccionExpediente as Codigo
from app.services.timeline_expediente import TITULOS_HISTORIAL, ZONA_ARGENTINA


TERMINALES = (EstadoExpediente.CERRADO.value, EstadoExpediente.ARCHIVADO.value, EstadoExpediente.DESISTIDO.value)
VALIDACION = (EstadoExpediente.PENDIENTE_VALIDACION.value, EstadoExpediente.PENDIENTE_REVALIDACION.value)
ACCIONES_VALIDACION = {Codigo.COMPLETAR_VALIDACION, Codigo.REVALIDAR_EXPEDIENTE}
ACCIONES_BLOQUEO = {
    Codigo.REVALIDAR_EXPEDIENTE, Codigo.VINCULAR_OP_CONTRATACION,
    Codigo.CONTROLAR_PROVEEDOR, Codigo.SELECCIONAR_PROVEEDOR,
}
ACCIONES_INCONSISTENCIA = {Codigo.REGULARIZAR_PROVEEDOR, Codigo.REVISAR_DOCUMENTACION_OP}
PRIORIDADES = {"URGENTE": 0, "ALTA": 1, "MEDIA": 2, "NORMAL": 3, "BAJA": 4}
LIMITE_RESUMEN = 8


def normalizar(texto: str) -> str:
    return "".join(c for c in normalize("NFD", texto.casefold().strip()) if not combining(c))


def clave_prioridad(prioridad: str | None) -> int:
    return PRIORIDADES.get((prioridad or "").strip().upper(), len(PRIORIDADES))


def clave_creacion(creado: datetime | None, tarea: TrabajoMesa):
    # Expediente.creado se registra con hora institucional sin zona.
    if creado is not None and creado.tzinfo is None:
        creado = creado.replace(tzinfo=ZONA_ARGENTINA)
    return creado is None, -creado.timestamp() if creado is not None else 0, tarea.tipo, tarea.id


class MesaControlService:
    def __init__(self, fabrica, proxima_accion):
        self._fabrica = fabrica
        self._proxima_accion = proxima_accion

    def consultar(
        self, *, indicador: IndicadorMesa | None = None, tipo: str | None = None,
        fondo: str | None = None, prioridad: str | None = None, accion: str | None = None,
        buscar: str = "", orden: OrdenMesa = "prioridad_recientes",
        pagina: int = 1, por_pagina: int = 15,
    ) -> MesaControlRead:
        hoy = datetime.now(ZONA_ARGENTINA).date()
        conteos = Counter(dict.fromkeys(("solicitudes", "activos", "validacion", "disposiciones"), 0))
        acciones: dict[str, str] = {}
        fondos: set[str] = set()
        prioridades: set[str] = set()
        alertas: list[tuple[tuple, AlertaMesa]] = []
        total = 0
        termino = normalizar(buscar)
        numero_liquidacion = normalizar_liquidacion(buscar)

        def clave(item: tuple[TrabajoMesa, datetime | None]):
            tarea, creado = item
            if orden == "prioridad_recientes":
                return clave_prioridad(tarea.prioridad), *clave_creacion(creado, tarea)
            dias = tarea.antiguedad if orden == "recientes" else -tarea.antiguedad
            prioridad_orden = clave_prioridad(tarea.prioridad) if orden == "prioridad" else 0
            return prioridad_orden, dias, tarea.numero.casefold(), tarea.tipo, tarea.id

        def agregar_alerta(tarea: TrabajoMesa, creado: datetime | None, categoria, causa: str):
            alerta = AlertaMesa(
                tipo=tarea.tipo, id=tarea.id, numero=tarea.numero, categoria=categoria, causa=causa,
                destino=tarea.destino,
            )
            orden_alerta = {"Bloqueo": 0, "Inconsistencia": 1, "Prioridad": 2}
            alertas.append(((orden_alerta[categoria], clave_prioridad(tarea.prioridad),
                             *clave_creacion(creado, tarea)), alerta))
            if len(alertas) > LIMITE_RESUMEN:
                alertas[:] = nsmallest(LIMITE_RESUMEN, alertas, key=lambda item: item[0])

        def trabajos(session: Session):
            nonlocal total
            expedientes_con_liquidacion = set(session.scalars(select(Documento.expediente_id).where(
                Documento.tipo == "OP", Documento.estado_op == "VIGENTE",
                Documento.liquidacion_distrito.is_not(None), Documento.numero_op == numero_liquidacion,
            ))) if numero_liquidacion else set()
            for tarea, categorias, creado in self._trabajos(session, hoy):
                conteos.update(categorias)
                acciones[tarea.accion_codigo] = min(
                    acciones.get(tarea.accion_codigo, tarea.accion_etiqueta), tarea.accion_etiqueta,
                )
                if tarea.fondo:
                    fondos.add(tarea.fondo)
                if tarea.prioridad:
                    prioridades.add(tarea.prioridad)
                if tarea.accion_codigo in ACCIONES_BLOQUEO and tarea.destino:
                    agregar_alerta(tarea, creado, "Bloqueo", tarea.destino.descripcion)
                elif tarea.accion_codigo in ACCIONES_INCONSISTENCIA and tarea.destino:
                    agregar_alerta(tarea, creado, "Inconsistencia", tarea.destino.descripcion)
                elif tarea.tipo == "solicitud" and clave_prioridad(tarea.prioridad) < 2:
                    agregar_alerta(tarea, creado, "Prioridad", f"Solicitud pendiente con prioridad {tarea.prioridad.lower()}.")

                if indicador and indicador not in categorias or tipo and tipo != tarea.tipo:
                    continue
                if fondo and fondo != (tarea.fondo or "sin_fondo"):
                    continue
                if prioridad and prioridad != (tarea.prioridad or "sin_prioridad"):
                    continue
                if accion and accion != tarea.accion_codigo:
                    continue
                if termino and tarea.id not in expedientes_con_liquidacion and not any(termino in normalizar(valor or "") for valor in (
                    tarea.numero, tarea.id_suna, tarea.establecimiento, tarea.concepto,
                )):
                    continue
                total += 1
                yield tarea, creado

        with self._fabrica() as session:
            hasta = pagina * por_pagina
            primeras = nsmallest(hasta, trabajos(session), key=clave)
            actividad = self._actividad(session)
        desde = (pagina - 1) * por_pagina
        return MesaControlRead(
            indicadores=dict(conteos), trabajos=[tarea for tarea, _ in primeras[desde:]], total=total,
            pagina=pagina, por_pagina=por_pagina,
            prioridades=sorted(prioridades, key=lambda valor: (clave_prioridad(valor), valor)),
            fondos=sorted(fondos), acciones=dict(sorted(acciones.items(), key=lambda item: item[1])),
            alertas=[alerta for _, alerta in sorted(alertas, key=lambda item: item[0])],
            actividad=actividad,
        )

    def _trabajos(self, session, hoy):
        decision_registrada = select(Decision.id_decision).where(
            Decision.solicitud_intervencion_id == cast(Solicitud.id_solicitud, String)
        ).exists()
        solicitudes = select(Solicitud).where(~decision_registrada).execution_options(yield_per=100)
        for solicitud in session.scalars(solicitudes):
            yield TrabajoMesa(
                tipo="solicitud", id=solicitud.id_solicitud, numero=solicitud.numero_solicitud,
                id_suna=solicitud.id_suna, establecimiento=solicitud.establecimiento,
                concepto=solicitud.motivo, prioridad=solicitud.prioridad.strip().upper() or None,
                estado=solicitud.estado, fecha_ingreso=solicitud.fecha_ingreso,
                antiguedad=max(0, (hoy - solicitud.fecha_ingreso).days),
                accion_codigo="REGISTRAR_DECISION", accion_etiqueta="Registrar decisión",
            ), ("solicitudes",), solicitud.creado

        disposicion_pendiente = select(Documento.secuencia).outerjoin(
            Disposicion, Disposicion.documento_op_secuencia == Documento.secuencia
        ).where(
            Documento.expediente_id == Expediente.id, func.upper(Documento.tipo) == "OP",
            Documento.estado_op != "INVALIDADA", Disposicion.fecha_formalizacion.is_(None),
        ).exists()
        expedientes = select(
            Expediente, Solicitud.prioridad, Solicitud.id_suna, disposicion_pendiente.label("disposicion_pendiente")
        ).outerjoin(Solicitud, cast(Solicitud.id_solicitud, String) == Expediente.solicitud_intervencion_id).where(
            Expediente.estado.not_in(TERMINALES),
            Expediente.tipo_tramite == "FONDO_COMPENSADOR",
        ).execution_options(yield_per=100)
        for expediente, prioridad, id_suna, pendiente in session.execute(expedientes):
            datos = ExpedienteRead.model_validate(expediente, from_attributes=True)
            proxima = self._proxima_accion.derivar(datos)
            if proxima.codigo == Codigo.CONSULTAR_HISTORIAL:
                continue
            categorias = ["activos"]
            if not proxima.circuito_legacy and (expediente.estado in VALIDACION or proxima.codigo in ACCIONES_VALIDACION):
                categorias.append("validacion")
            if not proxima.circuito_legacy and pendiente:
                categorias.append("disposiciones")
            fecha = expediente.creado.date() if expediente.creado.tzinfo is None else expediente.creado.astimezone(ZONA_ARGENTINA).date()
            yield TrabajoMesa(
                tipo="expediente", id=expediente.id, numero=expediente.numero_interno or expediente.id,
                id_suna=expediente.id_suna or id_suna, establecimiento=expediente.establecimiento,
                concepto=expediente.objeto, fondo=expediente.tipo_tramite,
                prioridad=(prioridad or "").strip().upper() or None, estado=expediente.estado,
                fecha_ingreso=fecha, antiguedad=max(0, (hoy - fecha).days),
                accion_codigo=proxima.codigo, accion_etiqueta=proxima.etiqueta, destino=proxima,
            ), categorias, expediente.creado

    @staticmethod
    def _actividad(session: Session) -> list[ActividadMesa]:
        eventos = session.execute(
            select(Historial, Expediente.numero_interno).join(Expediente, Expediente.id == Historial.expediente_id)
            .where(Expediente.tipo_tramite == "FONDO_COMPENSADOR")
            .order_by(Historial.registrado_en.desc(), Historial.id.desc()).limit(LIMITE_RESUMEN)
        )
        resultado = [
            ActividadMesa(
                tipo="expediente", id=evento.expediente_id, numero=numero or evento.expediente_id,
                evento_id=evento.id, operacion=TITULOS_HISTORIAL.get(evento.accion, evento.accion.replace("_", " ").capitalize()),
                usuario=evento.usuario, registrado_en=evento.registrado_en.replace(tzinfo=timezone.utc),
                fecha_administrativa=evento.fecha_administrativa,
            )
            for evento, numero in eventos
        ]
        decisiones = session.execute(select(Decision, Solicitud.numero_solicitud).join(
            Solicitud, cast(Solicitud.id_solicitud, String) == Decision.solicitud_intervencion_id
        ).order_by(Decision.fecha_decision.desc(), Decision.id_decision.desc()).limit(LIMITE_RESUMEN))
        resultado.extend(
            ActividadMesa(
                tipo="solicitud", id=decision.solicitud_intervencion_id, numero=numero,
                evento_id=decision.id_decision, operacion="Decisión administrativa registrada",
                usuario=decision.usuario_registrante, fecha_administrativa=decision.fecha_decision,
            )
            for decision, numero in decisiones
        )
        altas = session.scalars(select(Solicitud).order_by(
            Solicitud.fecha_ingreso.desc(), Solicitud.id_solicitud.desc()
        ).limit(LIMITE_RESUMEN))
        resultado.extend(
            ActividadMesa(
                tipo="solicitud", id=alta.id_solicitud, numero=alta.numero_solicitud,
                evento_id=alta.id_solicitud, operacion="Solicitud ingresada",
                usuario=alta.usuario_ingreso, fecha_administrativa=alta.fecha_ingreso,
            )
            for alta in altas
        )

        def fecha(evento: ActividadMesa):
            instante = evento.registrado_en and evento.registrado_en.astimezone(ZONA_ARGENTINA)
            return (
                instante.date() if instante else evento.fecha_administrativa,
                instante.time() if instante else datetime.min.time(), evento.evento_id,
            )

        return sorted(resultado, key=fecha, reverse=True)[:LIMITE_RESUMEN]
