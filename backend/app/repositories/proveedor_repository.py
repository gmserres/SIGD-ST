from typing import Protocol

from app.domain.proveedor import Proveedor
from app.schemas.auth import UsuarioRead
from app.schemas.proveedor import ProveedorActuacionRead


class ProveedorRepository(Protocol):
    def registrar(self, proveedor: Proveedor, actor: UsuarioRead) -> None: ...

    def modificar_razon_social(self, proveedor_id: str, razon_social: str, motivo: str, actor: UsuarioRead) -> Proveedor: ...

    def actualizar_estado(self, proveedor_id: str, activo: bool, motivo: str, actor: UsuarioRead) -> Proveedor: ...

    def revisar_importacion(
        self, filas: dict[str, str], *, actor: UsuarioRead, lote: str | None,
    ) -> tuple[dict[str, Proveedor], set[str]]: ...

    def historial(self, proveedor_id: str) -> list[ProveedorActuacionRead]: ...

    def obtener_por_id(
        self,
        proveedor_id: str,
    ) -> Proveedor | None:
        ...

    def obtener_por_cuit(
        self,
        cuit: str,
    ) -> Proveedor | None:
        ...

    def listar(
        self,
        *,
        buscar: str | None = None,
        activo: bool | None = None,
    ) -> list[Proveedor]:
        ...
