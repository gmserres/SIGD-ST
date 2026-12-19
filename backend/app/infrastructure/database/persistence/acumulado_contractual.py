from sqlalchemy import func, select

from app.infrastructure.database.models.documento_model import DocumentoModel


def bruto_op_validas_contratacion(contratacion_id):
    """Importe computable de una contratación, con el criterio del circuito de OP."""
    return select(func.coalesce(func.sum(DocumentoModel.importe_bruto_op), 0)).where(
        DocumentoModel.contratacion_id == contratacion_id,
        DocumentoModel.tipo == "OP",
        DocumentoModel.estado_op == "VIGENTE",
        DocumentoModel.numero_op.is_not(None),
    )
