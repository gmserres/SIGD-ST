from app.core.settings import get_database_url
from app.infrastructure.database.session import crear_fabrica_sesiones, crear_motor
from app.services.contrataciones import ContratacionesService


_engine = crear_motor(get_database_url())
_factory = crear_fabrica_sesiones(_engine)
contrataciones_service = ContratacionesService(_factory)
