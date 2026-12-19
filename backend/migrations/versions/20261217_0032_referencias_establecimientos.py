"""Relaciona solicitudes y expedientes con el catálogo de establecimientos."""

from alembic import op
import sqlalchemy as sa

revision = "20261217_0032"
down_revision = "20261217_0031"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("solicitudes_intervencion", sa.Column("establecimiento_id", sa.String(36)))
    op.create_foreign_key(
        "fk_solicitud_establecimiento", "solicitudes_intervencion", "establecimientos",
        ["establecimiento_id"], ["id"], ondelete="RESTRICT",
    )
    op.create_index("ix_solicitudes_intervencion_establecimiento_id", "solicitudes_intervencion", ["establecimiento_id"])
    op.create_table(
        "expedientes_establecimientos",
        sa.Column("expediente_id", sa.String(32), sa.ForeignKey("expedientes.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("establecimiento_id", sa.String(36), sa.ForeignKey("establecimientos.id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("nombre_abreviado", sa.String(120), nullable=False),
        sa.Column("posicion", sa.Integer(), nullable=False),
    )
    op.create_index("ix_expedientes_establecimientos_establecimiento_id", "expedientes_establecimientos", ["establecimiento_id"])


def downgrade():
    op.drop_table("expedientes_establecimientos")
    op.drop_index("ix_solicitudes_intervencion_establecimiento_id", table_name="solicitudes_intervencion")
    op.drop_constraint("fk_solicitud_establecimiento", "solicitudes_intervencion", type_="foreignkey")
    op.drop_column("solicitudes_intervencion", "establecimiento_id")
