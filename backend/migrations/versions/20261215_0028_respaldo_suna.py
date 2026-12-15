"""Respaldo original de solicitudes SUNA."""

import sqlalchemy as sa
from alembic import op

revision = "20261215_0028"
down_revision = "20261209_0027"
branch_labels = None
depends_on = None


def upgrade():
    tabla = "solicitudes_intervencion"
    op.add_column(tabla, sa.Column("respaldo_png", sa.LargeBinary()))
    op.add_column(tabla, sa.Column("respaldo_nombre", sa.String(64)))
    op.add_column(tabla, sa.Column("usuario_ingreso", sa.String()))
    op.create_index(
        "uq_solicitud_id_suna",
        tabla,
        [sa.text("trim(id_suna)")],
        unique=True,
        postgresql_where=sa.text("upper(trim(procedencia)) = 'SUNA'"),
    )


def downgrade():
    tabla = "solicitudes_intervencion"
    op.drop_index("uq_solicitud_id_suna", table_name=tabla)
    for columna in ("usuario_ingreso", "respaldo_nombre", "respaldo_png"):
        op.drop_column(tabla, columna)
