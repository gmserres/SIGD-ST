"""Persiste trazabilidad administrativa por expediente.

Revision ID: 20261130_0025
Revises: 20261130_0024
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261130_0025"
down_revision: Union[str, Sequence[str], None] = "20261130_0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "historial_expedientes",
        sa.Column("id", sa.Uuid(as_uuid=False), nullable=False),
        sa.Column("expediente_id", sa.String(length=32), nullable=False),
        sa.Column("accion", sa.String(length=100), nullable=False),
        sa.Column("fecha_administrativa", sa.Date(), nullable=True),
        sa.Column("registrado_en", sa.DateTime(), nullable=False),
        sa.Column("usuario_id", sa.String(length=36), nullable=True),
        sa.Column("usuario", sa.String(length=255), nullable=False),
        sa.Column("entidad_tipo", sa.String(length=64), nullable=True),
        sa.Column("entidad_id", sa.String(length=255), nullable=True),
        sa.Column("documento_op_id", sa.String(length=36), nullable=True),
        sa.Column("motivo", sa.Text(), nullable=True),
        sa.Column("detalle", sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(["expediente_id"], ["expedientes.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["usuario_id"], ["usuarios.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_historial_expedientes_fecha",
        "historial_expedientes",
        ["expediente_id", "registrado_en", "id"],
    )
    op.create_index(
        "ix_historial_expedientes_entidad",
        "historial_expedientes",
        ["entidad_tipo", "entidad_id"],
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.execute(sa.text("SELECT count(*) FROM historial_expedientes")).scalar_one():
        raise RuntimeError("No se puede eliminar el historial administrativo persistido.")
    op.drop_index("ix_historial_expedientes_entidad", table_name="historial_expedientes")
    op.drop_index("ix_historial_expedientes_fecha", table_name="historial_expedientes")
    op.drop_table("historial_expedientes")
