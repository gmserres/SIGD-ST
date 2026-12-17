"""Adecua el catálogo al padrón provincial y conserva UUID y datos existentes."""
from alembic import op
import sqlalchemy as sa

revision = "20261217_0030"
down_revision = "20261216_0029"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("establecimientos", "codigo_oficial", new_column_name="clave_provincial",
                    existing_type=sa.String(64), nullable=True)
    for nombre, longitud in (("cuee", 64), ("nivel", 80), ("direccion", 240), ("localidad", 120), ("ambito", 40)):
        op.add_column("establecimientos", sa.Column(nombre, sa.String(longitud)))
    op.create_unique_constraint("uq_establecimientos_cuee", "establecimientos", ["cuee"])


def downgrade():
    raise RuntimeError("La reversión requiere restaurar una copia para conservar los atributos institucionales.")
