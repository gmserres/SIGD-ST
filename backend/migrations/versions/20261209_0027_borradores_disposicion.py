"""Persistencia durable de borradores de disposiciones FC."""

import sqlalchemy as sa
from alembic import op

revision = "20261209_0027"
down_revision = "20261201_0026"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "borradores_disposicion",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("expediente_id", sa.String(32), sa.ForeignKey("expedientes.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("documento_secuencia", sa.Integer(), sa.ForeignKey("documentos.secuencia", ondelete="RESTRICT"), nullable=False, unique=True),
        sa.Column("contenido", sa.JSON(), nullable=False),
        sa.Column("huella_origen", sa.String(64), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("estado", sa.String(24), nullable=False),
        sa.Column("modificado_manualmente", sa.Boolean(), nullable=False),
        sa.Column("creado_por", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("actualizado_por", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("creado", sa.DateTime(timezone=True), nullable=False),
        sa.Column("actualizado", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("version >= 1", name="ck_borrador_disposicion_version"),
        sa.CheckConstraint("estado IN ('BORRADOR_PLANTILLA', 'EMITIDO')", name="ck_borrador_disposicion_estado"),
    )


def downgrade():
    op.drop_table("borradores_disposicion")
