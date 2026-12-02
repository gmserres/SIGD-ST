"""Contrataciones, vinculacion economica e invalidacion de OP.

Revision ID: 20261126_0023
Revises: 20261110_0022
Create Date: 2026-11-26
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261126_0023"
down_revision: Union[str, Sequence[str], None] = "20261110_0022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "contrataciones",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("expediente_id", sa.String(32), sa.ForeignKey("expedientes.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("proveedor_id", sa.Uuid(as_uuid=False), sa.ForeignKey("proveedores.id_proveedor", ondelete="RESTRICT"), nullable=False),
        sa.Column("proveedor_cuit", sa.String(11), nullable=False),
        sa.Column("objeto", sa.Text(), nullable=False),
        sa.Column("importe_original", sa.Numeric(18, 2), nullable=False),
        sa.Column("importe_vigente", sa.Numeric(18, 2), nullable=False),
        sa.Column("fecha", sa.Date(), nullable=False),
        sa.Column("estado", sa.String(16), nullable=False),
        sa.Column("usuario_responsable", sa.String(36), nullable=False),
        sa.Column("creada_en", sa.DateTime(), nullable=False),
        sa.CheckConstraint("importe_original > 0", name="ck_contrataciones_importe_original_positivo"),
        sa.CheckConstraint("importe_vigente >= 0", name="ck_contrataciones_importe_vigente_no_negativo"),
        sa.CheckConstraint("estado IN ('VIGENTE', 'ANULADA')", name="ck_contrataciones_estado"),
    )
    op.create_index("ix_contrataciones_expediente", "contrataciones", ["expediente_id"])
    op.create_index("ix_contrataciones_proveedor", "contrataciones", ["proveedor_id"])
    op.create_table(
        "modificaciones_contractuales",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("contratacion_id", sa.String(36), sa.ForeignKey("contrataciones.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("importe_anterior", sa.Numeric(18, 2), nullable=False),
        sa.Column("importe_nuevo", sa.Numeric(18, 2), nullable=False),
        sa.Column("motivo", sa.Text(), nullable=False),
        sa.Column("fecha_hora", sa.DateTime(), nullable=False),
        sa.Column("usuario_id", sa.String(36), nullable=False),
    )
    op.create_index("ix_modificaciones_contratacion_fecha", "modificaciones_contractuales", ["contratacion_id", "fecha_hora"])
    op.add_column("documentos", sa.Column("contratacion_id", sa.String(36), nullable=True))
    op.add_column("documentos", sa.Column("asociada_en", sa.DateTime(), nullable=True))
    op.add_column("documentos", sa.Column("asociada_por", sa.String(36), nullable=True))
    op.add_column("documentos", sa.Column("importe_bruto_op", sa.Numeric(18, 2), nullable=True))
    op.add_column("documentos", sa.Column("cuit_op", sa.String(11), nullable=True))
    op.add_column("documentos", sa.Column("numero_op", sa.String(255), nullable=True))
    op.add_column("documentos", sa.Column("estado_op", sa.String(32), nullable=False, server_default="VIGENTE"))
    op.add_column("documentos", sa.Column("motivo_invalidacion_op", sa.Text(), nullable=True))
    op.add_column("documentos", sa.Column("invalidada_en", sa.DateTime(), nullable=True))
    op.add_column("documentos", sa.Column("invalidada_por", sa.String(36), nullable=True))
    op.create_foreign_key("fk_documentos_contratacion", "documentos", "contrataciones", ["contratacion_id"], ["id"], ondelete="RESTRICT")
    op.execute(sa.text(
        "UPDATE documentos SET estado_op = 'PENDIENTE_IDENTIFICACION' "
        "WHERE upper(tipo) = 'OP' AND numero_op IS NULL"
    ))
    op.create_check_constraint(
        "ck_documentos_estado_op", "documentos",
        "estado_op IN ('VIGENTE', 'PENDIENTE_IDENTIFICACION', 'INVALIDADA')",
    )
    op.create_index("ix_documentos_contratacion", "documentos", ["contratacion_id"])
    op.create_index("uq_documentos_op_numero_vigente", "documentos", ["expediente_id", "numero_op"], unique=True, postgresql_where=sa.text("tipo = 'OP' AND estado_op = 'VIGENTE' AND numero_op IS NOT NULL"))
    op.create_table(
        "identificaciones_op",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("documento_secuencia", sa.Integer(), sa.ForeignKey("documentos.secuencia", ondelete="RESTRICT"), nullable=False),
        sa.Column("numero_anterior", sa.String(255), nullable=True),
        sa.Column("numero_nuevo", sa.String(255), nullable=False),
        sa.Column("motivo", sa.Text(), nullable=False),
        sa.Column("registrada_en", sa.DateTime(), nullable=False),
        sa.Column("usuario_id", sa.String(36), nullable=False),
        sa.Column("metodo", sa.String(32), nullable=False),
    )
    op.create_index("ix_identificaciones_op_documento_fecha", "identificaciones_op", ["documento_secuencia", "registrada_en"])


def downgrade() -> None:
    op.drop_index("ix_identificaciones_op_documento_fecha", table_name="identificaciones_op")
    op.drop_table("identificaciones_op")
    op.drop_index("uq_documentos_op_numero_vigente", table_name="documentos")
    op.drop_index("ix_documentos_contratacion", table_name="documentos")
    op.drop_constraint("ck_documentos_estado_op", "documentos", type_="check")
    op.drop_constraint("fk_documentos_contratacion", "documentos", type_="foreignkey")
    for column in ("invalidada_por", "invalidada_en", "motivo_invalidacion_op", "estado_op", "numero_op", "cuit_op", "importe_bruto_op", "asociada_por", "asociada_en", "contratacion_id"):
        op.drop_column("documentos", column)
    op.drop_index("ix_modificaciones_contratacion_fecha", table_name="modificaciones_contractuales")
    op.drop_table("modificaciones_contractuales")
    op.drop_index("ix_contrataciones_proveedor", table_name="contrataciones")
    op.drop_index("ix_contrataciones_expediente", table_name="contrataciones")
    op.drop_table("contrataciones")
