"""Fortalece referencias y hace append-only el historial administrativo.

Revision ID: 20261201_0026
Revises: 20261130_0025
Create Date: 2026-12-01
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20261201_0026"
down_revision: Union[str, Sequence[str], None] = "20261130_0025"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    usuario_fk = next(
        (
            fk["name"]
            for fk in inspector.get_foreign_keys("historial_expedientes")
            if fk.get("constrained_columns") == ["usuario_id"]
        ),
        None,
    )
    if usuario_fk:
        op.drop_constraint(usuario_fk, "historial_expedientes", type_="foreignkey")

    op.create_foreign_key(
        "fk_historial_expedientes_usuario_restrict",
        "historial_expedientes",
        "usuarios",
        ["usuario_id"],
        ["id"],
        ondelete="RESTRICT",
    )

    op.add_column(
        "historial_expedientes",
        sa.Column("documento_op_secuencia", sa.Integer(), nullable=True),
    )
    op.execute(
        sa.text(
            """
            UPDATE historial_expedientes AS h
               SET documento_op_secuencia = substring(h.documento_op_id from '^DOC-([0-9]+)$')::integer
             WHERE h.documento_op_id ~ '^DOC-[0-9]+$'
               AND EXISTS (
                   SELECT 1 FROM documentos d
                    WHERE d.secuencia = substring(h.documento_op_id from '^DOC-([0-9]+)$')::integer
               )
            """
        )
    )
    op.create_foreign_key(
        "fk_historial_expedientes_documento_restrict",
        "historial_expedientes",
        "documentos",
        ["documento_op_secuencia"],
        ["secuencia"],
        ondelete="RESTRICT",
    )

    op.create_check_constraint(
        "ck_historial_expedientes_accion_no_vacia",
        "historial_expedientes",
        "length(trim(accion)) > 0",
    )
    op.create_check_constraint(
        "ck_historial_expedientes_usuario_no_vacio",
        "historial_expedientes",
        "length(trim(usuario)) > 0",
    )

    op.execute(
        sa.text(
            """
            CREATE FUNCTION sigdst_rechazar_mutacion_historial()
            RETURNS trigger
            LANGUAGE plpgsql
            AS $$
            BEGIN
                RAISE EXCEPTION 'El historial administrativo es append-only; use una actuación rectificatoria.'
                    USING ERRCODE = '55000';
            END;
            $$
            """
        )
    )
    op.execute(
        sa.text(
            """
            CREATE TRIGGER trg_historial_expedientes_inmutable
            BEFORE UPDATE OR DELETE ON historial_expedientes
            FOR EACH ROW EXECUTE FUNCTION sigdst_rechazar_mutacion_historial()
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            "DROP TRIGGER IF EXISTS trg_historial_expedientes_inmutable ON historial_expedientes"
        )
    )
    op.execute(sa.text("DROP FUNCTION IF EXISTS sigdst_rechazar_mutacion_historial()"))
    op.drop_constraint(
        "ck_historial_expedientes_usuario_no_vacio", "historial_expedientes", type_="check"
    )
    op.drop_constraint(
        "ck_historial_expedientes_accion_no_vacia", "historial_expedientes", type_="check"
    )
    op.drop_constraint(
        "fk_historial_expedientes_documento_restrict", "historial_expedientes", type_="foreignkey"
    )
    op.drop_column("historial_expedientes", "documento_op_secuencia")
    op.drop_constraint(
        "fk_historial_expedientes_usuario_restrict", "historial_expedientes", type_="foreignkey"
    )
    op.create_foreign_key(
        "historial_expedientes_usuario_id_fkey",
        "historial_expedientes",
        "usuarios",
        ["usuario_id"],
        ["id"],
        ondelete="SET NULL",
    )
