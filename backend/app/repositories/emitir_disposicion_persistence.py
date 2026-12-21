from collections.abc import Callable
from decimal import Decimal
from typing import Protocol

from app.domain.disposicion import Disposicion
from app.domain.expediente import Expediente


class ExpedienteNoEncontradoAlEmitirError(LookupError):
    pass


class EstadoExpedienteIncompatibleError(ValueError):
    def __init__(self, expediente_id: str, estado: str) -> None:
        self.expediente_id = expediente_id
        self.estado = estado
        super().__init__(
            f"El expediente {expediente_id} no puede emitir una "
            f"Disposición desde el estado {estado}."
        )


class ContextoEmisionObsoletoError(ValueError):
    pass


class ExcesoContractualAlEmitirError(ContextoEmisionObsoletoError):
    def __init__(self, contratacion_id: str, objeto: str, contratado: Decimal, acumulado: Decimal):
        self.contratacion_id = contratacion_id
        self.contratado = contratado
        self.acumulado = acumulado
        self.exceso = acumulado - contratado
        super().__init__(
            f"No se puede emitir. La contratación «{objeto}» ({contratacion_id}) "
            f"tiene un importe vigente de ARS {contratado:.2f}, un total de Liquidaciones de Pago válidas "
            f"de ARS {acumulado:.2f} y un exceso de ARS {self.exceso:.2f}."
        )


class EmitirDisposicionPersistence(Protocol):
    def emitir(
        self,
        disposicion: Disposicion,
        expediente_id: str,
        *,
        version_borrador: int | None = None,
        verificar_origen: Callable[[], object] | None = None,
        preparar_documento: Callable[[Disposicion], Disposicion] | None = None,
    ) -> Disposicion | Expediente:
        ...
