"""Registra eventos administrativos dentro de la misma transacción ORM de origen."""
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import event, inspect
from sqlalchemy.orm import Session, object_session

from app.core.actor_context import (
    obtener_actor_actual,
    registrar_evento_historial_transaccional,
)
from app.infrastructure.database.models.checklist_fisico_model import ChecklistFisicoModel
from app.infrastructure.database.models.control_proveedor_op_model import ControlProveedorOPModel
from app.infrastructure.database.models.contratacion_model import ContratacionModel, ModificacionContractualModel
from app.infrastructure.database.models.disposicion_model import DisposicionModel
from app.infrastructure.database.models.documento_model import DocumentoModel
from app.infrastructure.database.models.expediente_model import ExpedienteModel
from app.infrastructure.database.models.historial_expediente_model import HistorialExpedienteModel
from app.infrastructure.database.models.seleccion_proveedor_model import SeleccionProveedorModel
from app.infrastructure.database.models.usuario_model import UsuarioModel
from app.infrastructure.database.models.validacion_administrativa_model import ValidacionAdministrativaModel
from app.schemas.historial import HistorialRead
from app.infrastructure.database.models.borrador_disposicion_model import BorradorDisposicionModel


def _snapshot_changes(model) -> dict[str, tuple[object, object]]:
    state = inspect(model)
    result = {}
    for attribute in state.attrs:
        history = attribute.history
        if not history.has_changes():
            continue
        previous = history.deleted[0] if history.deleted else None
        current = history.added[0] if history.added else getattr(model, attribute.key)
        result[attribute.key] = (previous, current)
    return result


def _event_data(model, inserted: bool, changes: dict[str, tuple[object, object]]):
    if isinstance(model, BorradorDisposicionModel):
        accion = getattr(model, "accion_historial", None)
        if accion:
            return (accion, "BORRADOR_DISPOSICION", model.id,
                    f"DOC-{model.documento_secuencia:06d}", None, f"Versión {model.version}")
        return None
    if isinstance(model, ExpedienteModel):
        if inserted:
            return ("EXPEDIENTE_CREADO", "EXPEDIENTE", model.id, None, None,
                    f"Expediente {model.numero_interno}")
        fields = {"fecha_cierre", "fecha_desistimiento", "fecha_archivo", "fecha_firma"}
        changed = fields.intersection(changes)
        if "fecha_cierre" in changed:
            return ("EXPEDIENTE_CERRADO", "EXPEDIENTE", model.id, None,
                    model.fecha_cierre, "Cierre del expediente")
        if "fecha_desistimiento" in changed:
            return ("EXPEDIENTE_DESISTIDO", "EXPEDIENTE", model.id, None,
                    model.fecha_desistimiento, model.motivo_desistimiento)
        if "fecha_archivo" in changed:
            return ("EXPEDIENTE_ARCHIVADO", "EXPEDIENTE", model.id, None,
                    model.fecha_archivo, "Archivo del expediente")
        if "fecha_firma" in changed:
            return ("DISPOSICION_FORMALIZADA_LEGACY", "EXPEDIENTE", model.id,
                    None, model.fecha_firma, "Formalización legacy")
        numeros = [
            f"{campo}: {changes[campo][0]!r} → {changes[campo][1]!r}"
            for campo in ("numero_interno", "numero_gdeba", "ejercicio") if campo in changes
        ]
        if numeros:
            return ("DATOS_ADMINISTRATIVOS_ACTUALIZADOS", "EXPEDIENTE", model.id,
                    None, None, "; ".join(numeros))
        if changes:
            return ("EXPEDIENTE_ACTUALIZADO", "EXPEDIENTE", model.id, None,
                    None, f"Expediente {model.numero_interno} actualizado")

    if isinstance(model, DocumentoModel):
        entity_id = f"DOC-{model.secuencia:06d}" if model.secuencia else None
        if inserted:
            action = "OP_CARGADA" if model.tipo.upper() == "OP" else "DOCUMENTO_CARGADO"
            return (action, "DOCUMENTO", entity_id, entity_id if action == "OP_CARGADA" else None,
                    None, f"{model.tipo}: {model.nombre_archivo}")
        if "estado_op" in changes and model.estado_op == "INVALIDADA":
            return ("OP_INVALIDADA", "DOCUMENTO", entity_id, entity_id,
                    model.invalidada_en.date() if model.invalidada_en else None,
                    model.motivo_invalidacion_op)
        if "contratacion_id" in changes and model.contratacion_id:
            return ("OP_ASOCIACION_CONTRACTUAL_REGULARIZADA", "DOCUMENTO", entity_id,
                    entity_id, model.asociada_en, f"Contratación {model.contratacion_id}")
        if "numero_op" in changes and model.numero_op:
            return ("OP_IDENTIFICACION_REGULARIZADA", "DOCUMENTO", entity_id,
                    entity_id, None, f"Número de OP: {model.numero_op}")

    if isinstance(model, ContratacionModel):
        if inserted:
            return ("CONTRATACION_CREADA", "CONTRATACION", model.id, None,
                    model.creada_en.date() if model.creada_en else None,
                    f"Proveedor CUIT {model.proveedor_cuit}; importe {model.importe_original}")
        if "estado" in changes and model.estado == "ANULADA":
            return ("CONTRATACION_ANULADA", "CONTRATACION", model.id, None,
                    None, "Contratación anulada")
        if "importe_vigente" in changes:
            anterior, nuevo = changes["importe_vigente"]
            session = object_session(model)
            modificacion = next((
                item for item in session.new
                if isinstance(item, ModificacionContractualModel)
                and item.contratacion_id == model.id
            ), None) if session is not None else None
            motivo = modificacion.motivo if modificacion else None
            return ("CONTRATACION_MODIFICADA", "CONTRATACION", model.id, None,
                    modificacion.fecha_hora.date() if modificacion else None,
                    f"Importe anterior {anterior}; importe nuevo {nuevo}." + (f" Motivo: {motivo}" if motivo else ""))

    if isinstance(model, DisposicionModel):
        entity_id = str(model.id_disposicion)
        documento_id = f"DOC-{model.documento_op_secuencia:06d}" if model.documento_op_secuencia else None
        if inserted:
            return ("DISPOSICION_GENERADA", "DISPOSICION", entity_id, documento_id,
                    model.fecha_emision.date() if model.fecha_emision else None,
                    f"Disposición {model.numero_disposicion}")
        if "fecha_formalizacion" in changes and model.fecha_formalizacion:
            return ("DISPOSICION_FORMALIZADA", "DISPOSICION", entity_id, documento_id,
                    model.fecha_formalizacion, f"Disposición {model.numero_disposicion}")

    if isinstance(model, ValidacionAdministrativaModel):
        if inserted:
            action = "EXPEDIENTE_VALIDADO_CON_OBSERVACIONES" if model.resultado == "VALIDADA_CON_OBSERVACIONES" else "EXPEDIENTE_VALIDADO"
            return (action, "VALIDACION", str(model.id), None,
                    model.fecha_validacion.date() if model.fecha_validacion else None,
                    model.motivo_observacion)
        if "fecha_invalidacion" in changes and model.fecha_invalidacion:
            return ("VALIDACION_INVALIDADA", "VALIDACION", str(model.id), None,
                    model.fecha_invalidacion.date(), model.motivo_invalidacion)

    if isinstance(model, ChecklistFisicoModel):
        if inserted or changes:
            return ("CHECKLIST_FISICO_REGISTRADO", "CHECKLIST_FISICO", str(model.id), None,
                    model.fecha_registro.date() if model.fecha_registro else None,
                    model.observaciones)

    if isinstance(model, ControlProveedorOPModel) and inserted:
        document_id = f"DOC-{model.documento_secuencia:06d}"
        return ("CONTROL_PROVEEDOR_OP_REGISTRADO", "CONTROL_PROVEEDOR_OP",
                str(model.id_control), document_id, model.fecha_control.date(),
                f"Estado {model.estado}; CUIT detectado {model.cuit_detectado or 'no disponible'}")

    if isinstance(model, SeleccionProveedorModel):
        if inserted:
            return ("PROVEEDOR_SELECCIONADO", "SELECCION_PROVEEDOR",
                    str(model.id_seleccion), None, model.fecha_seleccion.date(),
                    model.proveedor_razon_social)
        if "vigente" in changes and not model.vigente:
            return ("PROVEEDOR_REEMPLAZADO", "SELECCION_PROVEEDOR",
                    str(model.id_seleccion), None, None, model.motivo_reemplazo)
    return None


def _expediente_id(model) -> str:
    return model.id if isinstance(model, ExpedienteModel) else model.expediente_id


def _antes_de_flush(session: Session, _flush_context, _instances) -> None:
    try:
        if session.get_bind().dialect.name != "postgresql":
            return
    except Exception:
        return

    pending = session.info.setdefault("sigdst_historial_pendiente", [])
    processed = session.info.setdefault("sigdst_historial_objetos", set())
    for model in list(session.new) + list(session.dirty):
        if isinstance(model, HistorialExpedienteModel) or id(model) in processed:
            continue
        if (
            isinstance(model, ExpedienteModel)
            and session.info.get("sigdst_reapertura_explicita") == model.id
        ):
            processed.add(id(model))
            continue
        inserted = model in session.new
        if not inserted and not session.is_modified(model, include_collections=False):
            continue
        changes = {} if inserted else _snapshot_changes(model)
        event_data = _event_data(model, inserted, changes)
        if event_data is None:
            continue
        expediente_id = (
            model.id if isinstance(model, ExpedienteModel)
            else getattr(model, "expediente_id", None)
        )
        if not expediente_id:
            continue
        processed.add(id(model))
        pending.append((model, event_data))


def _despues_de_flush(session: Session, _flush_context) -> None:
    pending = session.info.pop("sigdst_historial_pendiente", [])
    actor = obtener_actor_actual()
    usuario_id = getattr(actor, "id", None)
    if usuario_id:
        with session.no_autoflush:
            actor_persistido = session.get(UsuarioModel, usuario_id)
        if actor_persistido is None:
            usuario_id = None
    usuario = getattr(actor, "nombre", None) or "sistema"
    for source, data in pending:
        accion, entidad_tipo, entidad_id, documento_id, fecha_administrativa, detalle = data
        if isinstance(source, DocumentoModel):
            entidad_id = f"DOC-{source.secuencia:06d}"
            if source.tipo.upper() == "OP":
                documento_id = entidad_id
        elif isinstance(source, (ValidacionAdministrativaModel, ChecklistFisicoModel)):
            entidad_id = str(source.id)
        evento = HistorialRead(
            id=str(uuid4()),
            expediente_id=_expediente_id(source),
            accion=accion,
            usuario=usuario,
            usuario_id=usuario_id,
            fecha=datetime.now(timezone.utc).replace(tzinfo=None),
            fecha_administrativa=fecha_administrativa,
            entidad_tipo=entidad_tipo,
            entidad_id=entidad_id,
            documento_op_id=documento_id,
            motivo=(source.motivo_desistimiento if isinstance(source, ExpedienteModel) and accion == "EXPEDIENTE_DESISTIDO" else
                    source.motivo_invalidacion_op if isinstance(source, DocumentoModel) and accion == "OP_INVALIDADA" else
                    source.motivo_invalidacion if isinstance(source, ValidacionAdministrativaModel) and accion == "VALIDACION_INVALIDADA" else None),
            detalle=detalle,
        )
        session.add(HistorialExpedienteModel(
            id=evento.id,
            expediente_id=evento.expediente_id,
            accion=evento.accion,
            fecha_administrativa=evento.fecha_administrativa,
            registrado_en=evento.fecha,
            usuario_id=evento.usuario_id,
            usuario=evento.usuario,
            entidad_tipo=evento.entidad_tipo,
            entidad_id=evento.entidad_id,
            documento_op_id=evento.documento_op_id,
            documento_op_secuencia=(source.secuencia if isinstance(source, DocumentoModel) else
                                    source.documento_op_secuencia if isinstance(source, DisposicionModel) else
                                    source.documento_secuencia if isinstance(source, (ControlProveedorOPModel, BorradorDisposicionModel)) else None),
            motivo=evento.motivo,
            detalle=evento.detalle,
        ))
        registrar_evento_historial_transaccional(evento)


def registrar_hooks_historial_transaccional() -> None:
    """Activa una única vez el registro append-only en el flush de cada transacción."""
    if not event.contains(Session, "before_flush", _antes_de_flush):
        event.listen(Session, "before_flush", _antes_de_flush)
    if not event.contains(Session, "after_flush_postexec", _despues_de_flush):
        event.listen(Session, "after_flush_postexec", _despues_de_flush)
