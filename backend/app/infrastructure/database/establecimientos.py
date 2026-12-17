from sqlalchemy import select
from sqlalchemy.orm import Session

from app.infrastructure.database.models.establecimiento_model import EstablecimientoModel


def establecimientos_activos(
    session: Session, ids, *, abreviatura: str | None = None,
) -> list[EstablecimientoModel]:
    criterio = (EstablecimientoModel.id.in_(ids) if ids else
                EstablecimientoModel.nombre_abreviado == abreviatura)
    consulta = select(EstablecimientoModel).where(
        criterio, EstablecimientoModel.activo.is_(True),
    ).order_by(EstablecimientoModel.id).with_for_update()
    filas = {fila.id: fila for fila in session.scalars(consulta)}
    if len(filas) != (len(ids) if ids else 1):
        raise ValueError("Seleccioná establecimientos activos del catálogo.")
    return [filas[identificador] for identificador in ids] if ids else list(filas.values())
