from datetime import datetime

from app.infrastructure.database.models.documento_model import (
    DocumentoModel,
)
from app.schemas.documento import DocumentoCreate, DocumentoRead


def a_modelo(
    expediente_id: str,
    data: DocumentoCreate,
    fecha_carga: datetime,
) -> DocumentoModel:
    return DocumentoModel(
        expediente_id=expediente_id,
        tipo=data.tipo,
        nombre_archivo=data.nombre_archivo,
        ruta=data.ruta,
        fecha_carga=fecha_carga,
        observaciones=data.observaciones,
        tamano_bytes=data.tamano_bytes,
        mime_type=data.mime_type,
        contratacion_id=data.contratacion_id,
        estado_op=(
            "PENDIENTE_IDENTIFICACION"
            if data.tipo.strip().upper() == "OP"
            else None
        ),
    )


def a_schema(modelo: DocumentoModel) -> DocumentoRead:
    return DocumentoRead(
        id=modelo.id,
        expediente_id=modelo.expediente_id,
        tipo=modelo.tipo,
        nombre_archivo=modelo.nombre_archivo,
        ruta=modelo.ruta,
        fecha_carga=modelo.fecha_carga,
        observaciones=modelo.observaciones,
        tamano_bytes=modelo.tamano_bytes,
        mime_type=modelo.mime_type,
        contratacion_id=modelo.contratacion_id,
        asociada_en=modelo.asociada_en,
        asociada_por=modelo.asociada_por,
        importe_bruto_op=modelo.importe_bruto_op,
        cuit_op=modelo.cuit_op,
        numero_op=modelo.numero_op,
        liquidacion_original=modelo.liquidacion_original,
        sustituye_liquidacion_id=(
            f"DOC-{modelo.sustituye_liquidacion_secuencia:06d}"
            if modelo.sustituye_liquidacion_secuencia is not None else None
        ),
        estado_op=modelo.estado_op,
        motivo_invalidacion_op=modelo.motivo_invalidacion_op,
        invalidada_en=modelo.invalidada_en,
        invalidada_por=modelo.invalidada_por,
    )
