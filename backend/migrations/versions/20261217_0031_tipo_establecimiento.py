"""Admite la clasificación institucional completa."""
from alembic import op
import sqlalchemy as sa

revision = "20261217_0031"
down_revision = "20261217_0030"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("establecimientos", "tipo", existing_type=sa.String(40), type_=sa.String(120))


def downgrade():
    raise RuntimeError("La reversión podría truncar tipos institucionales.")
