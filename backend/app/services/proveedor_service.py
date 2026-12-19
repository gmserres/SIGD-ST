from dataclasses import asdict
from uuid import uuid4

from app.domain.proveedor import (
    CuitProveedorDuplicadoError,
    Proveedor,
    normalizar_razon_social,
    validar_cuit,
)
from app.repositories.proveedor_repository import ProveedorRepository
from app.schemas.auth import UsuarioRead
from app.services.importacion_proveedores import importar_sicoince
from app.schemas.proveedor import (
    ProveedorActuacionRead,
    ProveedorCreate,
    ProveedorEstadoUpdate,
    ProveedorRead,
    ProveedorUpdate,
)


class ProveedorService:
    def __init__(self, repository: ProveedorRepository) -> None:
        self._repository = repository

    def registrar(self, data: ProveedorCreate, actor: UsuarioRead) -> ProveedorRead:
        proveedor = Proveedor(
            id_proveedor=str(uuid4()),
            cuit=validar_cuit(data.cuit),
            razon_social=data.razon_social,
        )
        if self._repository.obtener_por_cuit(proveedor.cuit) is not None:
            raise CuitProveedorDuplicadoError(
                "Ya existe un proveedor registrado con ese CUIT."
            )
        self._repository.registrar(proveedor, actor)
        return self._a_read(proveedor)

    def obtener_por_id(self, proveedor_id: str) -> ProveedorRead:
        proveedor = self._repository.obtener_por_id(proveedor_id)
        if proveedor is None:
            raise KeyError(proveedor_id)
        return self._a_read(proveedor)

    def obtener_por_cuit(self, cuit: str) -> ProveedorRead:
        proveedor = self._repository.obtener_por_cuit(cuit)
        if proveedor is None:
            raise KeyError(cuit)
        return self._a_read(proveedor)

    def listar(
        self,
        *,
        buscar: str | None = None,
        activo: bool | None = None,
    ) -> list[ProveedorRead]:
        return [
            self._a_read(proveedor)
            for proveedor in self._repository.listar(
                buscar=buscar,
                activo=activo,
            )
        ]

    def modificar_razon_social(self, proveedor_id: str, data: ProveedorUpdate, actor: UsuarioRead) -> ProveedorRead:
        return self._a_read(self._repository.modificar_razon_social(
            proveedor_id, normalizar_razon_social(data.razon_social), data.motivo, actor,
        ))

    def actualizar_estado(self, proveedor_id: str, data: ProveedorEstadoUpdate, actor: UsuarioRead) -> ProveedorRead:
        return self._a_read(self._repository.actualizar_estado(
            proveedor_id, data.activo, data.motivo, actor,
        ))

    def importar_csv(self, contenido: bytes, actor: UsuarioRead, confirmacion: str | None = None) -> dict:
        return importar_sicoince(self._repository, contenido, actor, confirmacion)

    def historial(self, proveedor_id: str) -> list[ProveedorActuacionRead]:
        return self._repository.historial(proveedor_id)

    @staticmethod
    def _a_read(proveedor: Proveedor) -> ProveedorRead:
        return ProveedorRead(**asdict(proveedor))
