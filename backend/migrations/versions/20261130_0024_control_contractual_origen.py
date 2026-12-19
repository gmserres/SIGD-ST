"""Permite auditar control de proveedor por contratación FC.

Revision ID: 20261130_0024
Revises: 20261126_0023
Create Date: 2026-11-30
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261130_0024"
down_revision: Union[str, Sequence[str], None] = "20261126_0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "controles_proveedor_op", "solicitud_intervencion_id",
        existing_type=sa.Uuid(as_uuid=False), nullable=True,
    )
    op.alter_column(
        "controles_proveedor_op", "seleccion_proveedor_id",
        existing_type=sa.Uuid(as_uuid=False), nullable=True,
    )
    op.add_column(
        "controles_proveedor_op",
        sa.Column("contratacion_id", sa.String(length=36), nullable=True),
    )
    op.create_foreign_key(
        "fk_controles_proveedor_op_contratacion",
        "controles_proveedor_op", "contrataciones",
        ["contratacion_id"], ["id"], ondelete="RESTRICT",
    )
    op.create_index(
        "ix_controles_proveedor_op_contratacion",
        "controles_proveedor_op", ["contratacion_id"],
    )
    op.create_check_constraint(
        "ck_controles_proveedor_op_origen",
        "controles_proveedor_op",
        "(contratacion_id IS NOT NULL AND seleccion_proveedor_id IS NULL) OR "
        "(contratacion_id IS NULL AND solicitud_intervencion_id IS NOT NULL "
        "AND seleccion_proveedor_id IS NOT NULL)",
    )
    op.add_column(
        "disposiciones",
        sa.Column("contratacion_id", sa.String(length=36), nullable=True),
    )
    op.create_foreign_key(
        "fk_disposiciones_contratacion",
        "disposiciones", "contrataciones", ["contratacion_id"], ["id"],
        ondelete="RESTRICT",
    )


def downgrade() -> None:
    bind = op.get_bind()
    controles_manual = bind.execute(sa.text(
        "SELECT count(*) FROM controles_proveedor_op "
        "WHERE contratacion_id IS NOT NULL"
    )).scalar_one()
    disposiciones_contractuales = bind.execute(sa.text(
        "SELECT count(*) FROM disposiciones WHERE contratacion_id IS NOT NULL"
    )).scalar_one()
    if controles_manual or disposiciones_contractuales:
        raise RuntimeError(
            "No se puede bajar a 0023: existen controles o disposiciones con "
            "trazabilidad contractual que 0023 no puede representar."
        )
    op.drop_constraint(
        "fk_disposiciones_contratacion", "disposiciones", type_="foreignkey"
    )
    op.drop_column("disposiciones", "contratacion_id")
    op.drop_constraint(
        "ck_controles_proveedor_op_origen", "controles_proveedor_op",
        type_="check",
    )
    op.drop_index(
        "ix_controles_proveedor_op_contratacion", table_name="controles_proveedor_op"
    )
    op.drop_constraint(
        "fk_controles_proveedor_op_contratacion", "controles_proveedor_op",
        type_="foreignkey",
    )
    op.drop_column("controles_proveedor_op", "contratacion_id")
    op.alter_column(
        "controles_proveedor_op", "seleccion_proveedor_id",
        existing_type=sa.Uuid(as_uuid=False), nullable=False,
    )
    op.alter_column(
        "controles_proveedor_op", "solicitud_intervencion_id",
        existing_type=sa.Uuid(as_uuid=False), nullable=False,
    )
