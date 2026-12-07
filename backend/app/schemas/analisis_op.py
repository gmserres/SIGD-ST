from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field


class DocumentoComercialExtraido(BaseModel):
    tipo: str
    letra: str
    numero: str
    fecha: str
    importe: Decimal


class RetencionExtraida(BaseModel):
    concepto: str
    importe: Decimal


class AnalisisOPRead(BaseModel):
    expediente_id: str
    documento_op_id: str | None = None
    modo: str
    op_detectada: bool
    proveedor: Optional[str]
    cuit: Optional[str]
    fondo: Optional[str]
    orden_pago: Optional[str]
    liquidacion: Optional[str]
    fecha_op: Optional[str]
    importe_bruto: Optional[Decimal]
    importe_neto: Optional[Decimal]
    importe_total_retenciones: Decimal | None = None
    valor_uc: Decimal | None
    norma_uc: str | None
    cantidad_uc: Decimal | None
    procedimiento: Optional[str]
    articulo: Optional[str]
    inciso: Optional[str]
    encuadre_legal: Optional[str]
    documentos_comerciales: List[DocumentoComercialExtraido]
    retenciones: List[RetencionExtraida]
    validaciones: List[str]
    advertencias: List[str]
    faltantes: List[str]
    bloqueos_deterministicos: List[str] = Field(default_factory=list)
    advertencias_deterministicas: List[str] = Field(default_factory=list)
