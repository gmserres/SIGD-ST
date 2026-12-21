"""Impide vigencias UC solapadas incluso fuera del servicio."""
from alembic import op

revision = "20261217_0037"
down_revision = "20261217_0036"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE configuraciones_uc
        ADD CONSTRAINT ex_configuraciones_uc_sin_solapamiento
        EXCLUDE USING gist (daterange(fecha_inicio_vigencia, fecha_fin_vigencia, '[]') WITH &&)
    """)


def downgrade() -> None:
    op.drop_constraint("ex_configuraciones_uc_sin_solapamiento", "configuraciones_uc")
