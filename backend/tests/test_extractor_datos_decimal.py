import unittest
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from app.modules.documentos.extractor_datos import (
    extraer_datos_op_desde_pdf,
    extraer_importe_por_etiqueta,
    normalizar_importe,
)
from app.modules.inteligencia.comparador import comparar_total_facturas


class ExtractorDatosDecimalTest(unittest.TestCase):
    def test_importes_argentinos_y_decimales_canonicos_sin_float(self) -> None:
        casos = {
            "540.000,00": Decimal("540000.00"),
            "540000,00": Decimal("540000.00"),
            "540000.00": Decimal("540000.00"),
            "540,000.00": Decimal("540000.00"),
            "1.200.000,00": Decimal("1200000.00"),
            "1,200,000.00": Decimal("1200000.00"),
        }
        for entrada, esperado in casos.items():
            with self.subTest(entrada=entrada):
                resultado = normalizar_importe(entrada)
                self.assertEqual(resultado, esperado)
                self.assertIsInstance(resultado, Decimal)

    def test_formato_sicoince_no_trunca_miles_con_puntos(self) -> None:
        importe, etiqueta = extraer_importe_por_etiqueta(
            "Monto Total de Facturas: $ 1.500.000,00",
            ["Monto Total de Facturas"],
        )
        self.assertEqual(etiqueta, "Monto Total de Facturas")
        self.assertEqual(importe, Decimal("1500000.00"))

    def test_extrae_pdf_con_importes_exactos_y_suma_retenciones(self) -> None:
        texto = """DOCUMENTO FICTICIO
Orden de Pago Nro. OP 990004/2026
Fecha Emisión 24/11/2026
Fondo Fondo Compensador
Razón Social Proveedor de Prueba FC03
CUIT 30-71807806-3
FAC[A]00008-00310001 19/11/2026 $540.000,00
FAC[A]00008-00310002 20/11/2026 $360.000,00
Retención Ganancias: $18.000,00
Retención Ingresos Brutos: $27.000,00
Retención IVA a Inscriptos: $40.500,00
Retención SUSS: $9.000,00
Monto Total de Facturas $900.000,00
Monto Neto a Pagar $805.500,00
"""
        with patch(
            "app.modules.documentos.extractor_datos.extraer_texto_pdf",
            return_value=(texto, 1, []),
        ):
            datos = extraer_datos_op_desde_pdf(Path("op-prueba.pdf"))

        self.assertEqual(datos.orden_pago, "OP 990004/2026")
        self.assertEqual(datos.proveedor, "Proveedor de Prueba FC03")
        self.assertEqual(datos.cuit, "30-71807806-3")
        self.assertEqual(datos.monto_total_facturas, Decimal("900000.00"))
        self.assertEqual(datos.monto_neto_pagar, Decimal("805500.00"))
        self.assertEqual(
            [factura.importe for factura in datos.facturas],
            [Decimal("540000.00"), Decimal("360000.00")],
        )
        self.assertEqual(
            sum((ret.importe for ret in datos.retenciones), Decimal("0.00")),
            Decimal("94500.00"),
        )
        self.assertEqual(
            comparar_total_facturas(
                total_op=datos.monto_total_facturas,
                facturas=datos.facturas,
            ).estado,
            "CONSISTENTE",
        )


if __name__ == "__main__":
    unittest.main()
