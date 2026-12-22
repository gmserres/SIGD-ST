"""Cambio obligatorio de credenciales y auditoría de usuarios."""
import sqlalchemy as sa
from alembic import op

revision = "20261217_0038"
down_revision = "20261217_0037"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("usuarios", sa.Column("cambio_clave_pendiente", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "historial_usuarios",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("responsable_id", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT")),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("operacion", sa.String(32), nullable=False),
        sa.Column("registrada_en", sa.DateTime(), nullable=False),
        sa.Column("anterior", sa.JSON()),
        sa.Column("nuevo", sa.JSON()),
        sa.Column("referencia", sa.String(255)),
    )
    op.execute("""
        CREATE TRIGGER historial_usuarios_inmutable BEFORE UPDATE OR DELETE ON historial_usuarios
        FOR EACH ROW EXECUTE FUNCTION sigdst_rechazar_mutacion_historial()
    """)


def downgrade():
    op.drop_table("historial_usuarios")
    op.drop_column("usuarios", "cambio_clave_pendiente")
