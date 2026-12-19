from logging.config import fileConfig

from sqlalchemy import engine_from_config
from sqlalchemy import pool
from sqlalchemy.engine import URL

from alembic import context

from app.core.database_safety import validate_migration_target
from app.core.settings import get_database_url
from app.infrastructure.database.base import Base
from app.infrastructure.database.models import control_proveedor_op_model
from app.infrastructure.database.models import decision_administrativa_model
from app.infrastructure.database.models import disposicion_model
from app.infrastructure.database.models import documento_model
from app.infrastructure.database.models import checklist_fisico_model
from app.infrastructure.database.models import configuracion_uc_model
from app.infrastructure.database.models import expediente_model
from app.infrastructure.database.models import establecimiento_model
from app.infrastructure.database.models import proveedor_model, parametros_model
from app.infrastructure.database.models import seleccion_proveedor_model
from app.infrastructure.database.models import solicitud_intervencion_model
from app.infrastructure.database.models import validacion_administrativa_model
from app.infrastructure.database.models import usuario_model
from app.infrastructure.database.models import contratacion_model
from app.infrastructure.database.models import historial_expediente_model
from app.infrastructure.database.models import borrador_disposicion_model

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

database_url = get_database_url(explicit_only=True)
if not database_url:
    raise RuntimeError(
        "Alembic requiere una URL exportada explícitamente en el proceso; "
        "no se toma backend/.env como destino de migración."
    )
database_url = validate_migration_target(database_url)
if isinstance(database_url, URL):
    database_url = database_url.render_as_string(hide_password=False)

config.set_main_option(
    "sqlalchemy.url",
    database_url.replace("%", "%%"),
)

# add your model's MetaData object here
# for 'autogenerate' support
target_metadata = Base.metadata

# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
