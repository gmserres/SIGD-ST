"""Identidad distrital y trazabilidad de liquidaciones SICOINCE."""

import sqlalchemy as sa
from alembic import op

revision = "20261217_0035"
down_revision = "20261217_0034"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("documentos", sa.Column("liquidacion_distrito", sa.String(3)))
    op.add_column("documentos", sa.Column("liquidacion_fondo", sa.String(64)))
    op.add_column("documentos", sa.Column("liquidacion_original", sa.String(255)))
    op.add_column("documentos", sa.Column("sustituye_liquidacion_secuencia", sa.Integer()))
    op.create_check_constraint(
        "ck_documentos_identidad_liquidacion_completa", "documentos",
        "(liquidacion_distrito IS NULL AND liquidacion_fondo IS NULL AND liquidacion_original IS NULL) OR "
        "(tipo = 'OP' AND liquidacion_distrito IS NOT NULL AND liquidacion_fondo IS NOT NULL "
        "AND liquidacion_original IS NOT NULL AND numero_op IS NOT NULL)",
    )
    op.create_check_constraint(
        "ck_documentos_liquidacion_formato_canonico", "documentos",
        "liquidacion_distrito IS NULL OR "
        "(liquidacion_distrito ~ '^[0-9]{3}$' AND numero_op ~ '^[1-9][0-9]{3}-[1-9][0-9]{0,17}$')",
    )
    op.create_foreign_key(
        "fk_documentos_liquidacion_sustituida", "documentos", "documentos",
        ["sustituye_liquidacion_secuencia"], ["secuencia"], ondelete="RESTRICT",
    )
    op.create_index(
        "uq_documentos_liquidacion_vigente", "documentos",
        ["liquidacion_distrito", "liquidacion_fondo", "numero_op"], unique=True,
        postgresql_where=sa.text("tipo = 'OP' AND estado_op = 'VIGENTE' AND liquidacion_distrito IS NOT NULL"),
    )


def downgrade():
    op.drop_index("uq_documentos_liquidacion_vigente", table_name="documentos")
    op.drop_constraint("fk_documentos_liquidacion_sustituida", "documentos", type_="foreignkey")
    op.drop_constraint("ck_documentos_identidad_liquidacion_completa", "documentos", type_="check")
    op.drop_constraint("ck_documentos_liquidacion_formato_canonico", "documentos", type_="check")
    for campo in ("sustituye_liquidacion_secuencia", "liquidacion_original", "liquidacion_fondo", "liquidacion_distrito"):
        op.drop_column("documentos", campo)
