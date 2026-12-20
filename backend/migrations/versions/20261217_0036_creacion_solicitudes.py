"""Registrar el instante de creación de nuevas solicitudes."""

import sqlalchemy as sa
from alembic import op

revision = "20261217_0036"
down_revision = "20261217_0035"
branch_labels = None
depends_on = None


def upgrade():
    # Los registros anteriores no tienen un instante de alta comprobable.
    op.add_column("solicitudes_intervencion", sa.Column("creado", sa.DateTime(timezone=True), nullable=True))
    op.alter_column("solicitudes_intervencion", "creado", server_default=sa.func.now())


def downgrade():
    op.drop_column("solicitudes_intervencion", "creado")
