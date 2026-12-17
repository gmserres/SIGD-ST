"""Integridad y trazabilidad institucional del maestro de proveedores."""

from alembic import op
import sqlalchemy as sa

revision = "20261217_0033"
down_revision = "20261217_0032"
branch_labels = None
depends_on = None


def upgrade():
    op.create_check_constraint("ck_proveedores_cuit_ascii", "proveedores", "cuit ~ '^[0-9]{11}$'")
    op.create_check_constraint(
        "ck_proveedores_razon_social", "proveedores", "length(trim(razon_social)) BETWEEN 1 AND 255",
    )
    op.add_column("contrataciones", sa.Column("proveedor_razon_social", sa.String(255)))
    op.create_table(
        "historial_proveedores",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("proveedor_id", sa.Uuid(as_uuid=False), sa.ForeignKey("proveedores.id_proveedor", ondelete="RESTRICT"), nullable=False),
        sa.Column("accion", sa.String(32), nullable=False),
        sa.Column("registrada_en", sa.DateTime(timezone=True), nullable=False),
        sa.Column("usuario_id", sa.String(36), sa.ForeignKey("usuarios.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("usuario_nombre", sa.String(255), nullable=False),
        sa.Column("valor_anterior", sa.JSON()),
        sa.Column("valor_nuevo", sa.JSON(), nullable=False),
        sa.Column("motivo", sa.Text()),
    )
    op.create_index("ix_historial_proveedores_proveedor_id", "historial_proveedores", ["proveedor_id", "id"])
    op.execute("""CREATE TRIGGER trg_historial_proveedores_inmutable
        BEFORE UPDATE OR DELETE ON historial_proveedores
        FOR EACH ROW EXECUTE FUNCTION sigdst_rechazar_mutacion_historial()""")
    op.execute("""CREATE FUNCTION sigdst_rechazar_cambio_identidad_proveedor()
        RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
            IF OLD.id_proveedor IS DISTINCT FROM NEW.id_proveedor OR OLD.cuit IS DISTINCT FROM NEW.cuit THEN
                RAISE EXCEPTION 'El UUID y CUIT del proveedor son inmutables.' USING ERRCODE = '23514';
            END IF;
            RETURN NEW;
        END;
        $$""")
    op.execute("""CREATE TRIGGER trg_proveedor_identidad_inmutable
        BEFORE UPDATE OF id_proveedor, cuit ON proveedores
        FOR EACH ROW EXECUTE FUNCTION sigdst_rechazar_cambio_identidad_proveedor()""")


def downgrade():
    op.execute("DROP TRIGGER trg_proveedor_identidad_inmutable ON proveedores")
    op.execute("DROP FUNCTION sigdst_rechazar_cambio_identidad_proveedor()")
    op.drop_table("historial_proveedores")
    op.drop_column("contrataciones", "proveedor_razon_social")
    op.drop_constraint("ck_proveedores_razon_social", "proveedores", type_="check")
    op.drop_constraint("ck_proveedores_cuit_ascii", "proveedores", type_="check")
