"""Crea el catálogo persistente de establecimientos sin cargar un padrón."""
from alembic import op
import sqlalchemy as sa

revision = "20261216_0029"
down_revision = "20261215_0028"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "establecimientos",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("codigo_oficial", sa.String(64), nullable=False, unique=True),
        sa.Column("nombre_completo", sa.String(240), nullable=False),
        sa.Column("nombre_abreviado", sa.String(120), nullable=False),
        sa.Column("tipo", sa.String(40), nullable=False),
        sa.Column("numero", sa.String(32), nullable=True),
        sa.Column("activo", sa.Boolean(), nullable=False, server_default=sa.true()),
    )


def downgrade():
    op.drop_table("establecimientos")
