"""Configuración institucional y ejercicios explícitos para Fondo Compensador."""

import sqlalchemy as sa
from alembic import op

revision = "20261217_0034"
down_revision = "20261217_0033"
branch_labels = None
depends_on = None


def upgrade():
    parametros = op.create_table(
        "parametros_institucionales",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("ejercicio", sa.Integer(), nullable=False),
        sa.Column("codigo_distrito", sa.String(3), nullable=False),
        sa.Column("moneda", sa.String(3), nullable=False),
        *(sa.Column(campo, sa.String(255), nullable=False) for campo in (
            "organismo", "distrito", "localidad", "provincia", "dependencia", "zona_horaria",
        )),
        sa.CheckConstraint("id = 1", name="ck_parametros_institucionales_unicos"),
    )
    op.bulk_insert(parametros, [{
        "id": 1, "ejercicio": 2026, "codigo_distrito": "033", "moneda": "ARS",
        "organismo": "Consejo Escolar de General Alvarado", "distrito": "General Alvarado",
        "localidad": "Miramar", "provincia": "Buenos Aires",
        "dependencia": "Dirección General de Cultura y Educación",
        "zona_horaria": "America/Argentina/Buenos_Aires",
    }])
    op.create_table(
        "historial_configuracion",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("accion", sa.String(32), nullable=False),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("registrada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("motivo", sa.String(255), nullable=False),
        sa.Column("anterior", sa.JSON()),
        sa.Column("nuevo", sa.JSON(), nullable=False),
    )
    op.execute("""CREATE TRIGGER trg_historial_configuracion_inmutable
        BEFORE UPDATE OR DELETE ON historial_configuracion
        FOR EACH ROW EXECUTE FUNCTION sigdst_rechazar_mutacion_historial()""")
    for tabla in ("expedientes", "contrataciones", "disposiciones"):
        op.add_column(tabla, sa.Column("ejercicio", sa.Integer()))
    op.add_column("contrataciones", sa.Column("encuadre_uc", sa.JSON()))
    op.add_column("documentos", sa.Column("contexto_uc", sa.JSON()))
    op.add_column("documentos", sa.Column("ejercicio_imputacion", sa.Integer()))
    op.add_column("disposiciones", sa.Column("ejercicio_imputacion", sa.Integer()))
    op.add_column("disposiciones", sa.Column("fecha_disposicion", sa.Date()))
    op.add_column("disposiciones", sa.Column("contexto_uc", sa.JSON()))


def downgrade():
    raise RuntimeError("La reversión eliminaría parámetros y datos institucionales persistidos.")
