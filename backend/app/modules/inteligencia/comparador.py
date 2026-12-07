from dataclasses import dataclass
from decimal import Decimal, InvalidOperation


@dataclass
class ResultadoComparacion:
    estado: str
    total_op: Decimal | None
    total_facturas: Decimal | None
    diferencia: Decimal | None
    mensaje: str


def _decimal_monetario(valor: object) -> Decimal:
    try:
        return Decimal(str(valor)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError, TypeError) as exc:
        raise ValueError("El importe monetario no es válido.") from exc


def comparar_total_facturas(*, total_op: Decimal | str | int | float | None, facturas: list) -> ResultadoComparacion:
    if total_op is None:
        return ResultadoComparacion(
            estado="SIN_TOTAL_OP",
            total_op=None,
            total_facturas=None,
            diferencia=None,
            mensaje="No se detectó monto total de OP para comparar.",
        )

    if not facturas:
        return ResultadoComparacion(
            estado="SIN_FACTURAS",
            total_op=total_op,
            total_facturas=None,
            diferencia=None,
            mensaje="No se detectaron facturas liquidadas para comparar.",
        )

    total_op_decimal = _decimal_monetario(total_op)
    total_facturas = sum(
        (_decimal_monetario(getattr(f, "importe", 0)) for f in facturas),
        Decimal("0.00"),
    )
    diferencia = total_facturas - total_op_decimal

    if abs(diferencia) <= Decimal("1.00"):
        return ResultadoComparacion(
            estado="CONSISTENTE",
            total_op=total_op_decimal,
            total_facturas=total_facturas,
            diferencia=0,
            mensaje="La suma de facturas coincide con el monto total informado en la OP.",
        )

    return ResultadoComparacion(
        estado="INCONSISTENTE",
            total_op=total_op_decimal,
        total_facturas=total_facturas,
        diferencia=diferencia,
        mensaje="La suma de facturas no coincide con el monto total informado en la OP.",
    )
