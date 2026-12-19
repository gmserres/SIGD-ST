from decimal import Decimal
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase
from zipfile import ZipFile

from docx.enum.text import WD_ALIGN_PARAGRAPH
from lxml import etree

from app.modules.documentos.extractor_datos import extraer_facturas_liquidadas
from app.modules.inteligencia.comparador import comparar_total_facturas, importe_comprobante
from app.services.disposicion_docx import ComprobantesWordInconsistentesError, DisposicionDocxService


class WordInstitucionalFCTest(TestCase):
    def setUp(self):
        self.servicio = DisposicionDocxService(Path("."))
        self.expediente = SimpleNamespace(numero_interno="PRUEBA-WORD")
        self.borrador = SimpleNamespace(
            visto="Miramar, General Alvarado, 3 de octubre de 2026\nVISTO el expediente de prueba.",
            considerando="CONSIDERANDO:\nFundamento de prueba.\n"
                         "| Factura | Fecha | Importe |\n| --- | --- | ---: |\n"
                         "| FAC[B]00001-00000001 | 01/10/2026 | $ 100,00 |",
            dispone="Por ello,\nEL CUERPO DE CONSEJEROS ESCOLARES DEL DISTRITO DE GENERAL ALVARADO\nDISPONE\n"
                    "ARTÍCULO 1°. Aprobar.\nARTÍCULO 2°. Autorizar.\n"
                    "| Concepto | Detalle |\n| --- | ---: |\n"
                    "| Importe bruto | $ 100,00 |\n| **Monto Neto a Pagar** | **$ 90,00** |\n"
                    "ARTÍCULO 3°. Determinar.\nARTÍCULO 4°. Imputar.\nARTÍCULO 5°. Registrar.\n"
                    "**DISPOSICIÓN N° 001/2026**\n**EXPEDIENTE: PRUEBA-WORD**",
        )

    def test_membrete_articulos_y_tablas_nativas(self):
        doc = self.servicio.construir_documento(self.borrador, self.expediente, "001/2026", importe_bruto=Decimal("100"))
        sec = doc.sections[0]
        self.assertAlmostEqual(sec.left_margin.cm, 2.75, places=2)
        self.assertAlmostEqual(sec.right_margin.cm, 2.25, places=2)
        self.assertEqual(len(sec.header._element.xpath(".//a:blip")), 2)
        self.assertEqual(len(doc.tables), 2)
        comprobantes, economica = doc.tables
        self.assertEqual(len(comprobantes.rows), 3)
        self.assertEqual(comprobantes.rows[-1].cells[0].text, "TOTAL")
        total = comprobantes.rows[-1].cells[-1]
        self.assertEqual(total.paragraphs[0].alignment, WD_ALIGN_PARAGRAPH.RIGHT)
        self.assertTrue(total.paragraphs[0].runs[0].bold)
        self.assertTrue(total._tc.xpath("w:tcPr/w:tcBorders/w:top"))
        self.assertTrue(comprobantes.rows[0]._tr.xpath("w:trPr/w:tblHeader"))
        self.assertTrue(economica._tbl.xpath("w:tblPr/w:tblBorders/w:insideH[@w:val='nil']"))
        neto = economica.rows[-1].cells[1].paragraphs[0].runs[0]
        self.assertTrue(neto.bold)
        self.assertEqual(neto.font.size.pt, 14)
        articulos = [p for p in doc.paragraphs if p.text.startswith("ARTÍCULO")]
        self.assertEqual(len(articulos), 5)
        for p in articulos:
            self.assertEqual(p.paragraph_format.first_line_indent, 0)
            self.assertEqual(p.alignment, WD_ALIGN_PARAGRAPH.JUSTIFY)
            self.assertTrue(p.runs[0].bold)
            self.assertFalse(p.runs[-1].bold)
        self.assertFalse(doc._element.xpath(".//w:highlight"))
        self.assertNotIn("**", doc._element.xml)
        textos = [p.text for p in doc.paragraphs]
        self.assertEqual(textos.count("DISPOSICIÓN N° 001/2026"), 1)
        self.assertEqual(textos.count("EXPEDIENTE: PRUEBA-WORD"), 1)

    def test_espaciado_exterior_y_paginacion_de_bloques(self):
        encabezado = "EL CUERPO DE CONSEJEROS ESCOLARES DEL DISTRITO DE GENERAL ALVARADO"
        plantilla = Path(__file__).resolve().parents[2] / "storage/templates/disposicion_fc_v2026.md"
        self.assertIn(f"\n{encabezado}\nDISPONE\n", plantilla.read_text(encoding="utf-8"))
        doc = self.servicio.construir_documento(self.borrador, self.expediente)
        self.assertEqual(self.servicio._texto_del_word(doc).count(encabezado), 1)
        parrafos = {p.text: p.paragraph_format for p in doc.paragraphs}
        bloques = {
            "CONSIDERANDO:": (12, 12, True),
            encabezado: (12, 0, True),
            "DISPONE": (0, 12, True),
            "DISPOSICIÓN N° ____/____": (12, 0, True),
            "EXPEDIENTE: PRUEBA-WORD": (0, 12, False),
        }
        for titulo, (antes, despues, con_siguiente) in bloques.items():
            with self.subTest(titulo=titulo):
                f = parrafos[titulo]
                self.assertEqual((f.space_before.pt, f.space_after.pt), (antes, despues))
                self.assertTrue(f.keep_together)
                self.assertEqual(f.keep_with_next, con_siguiente)
        self.assertTrue(all(p.text for p in doc.paragraphs))
        self.assertEqual(parrafos["Miramar, General Alvarado, 3 de octubre de 2026"].space_after.pt, 12)
        self.assertEqual(parrafos["Fundamento de prueba."].space_after.pt, 6)
        articulos = [p for p in doc.paragraphs if p.text.startswith("ARTÍCULO")]
        self.assertIsNone(articulos[0].paragraph_format.space_before)
        for articulo in articulos[1:]:
            f = articulo.paragraph_format
            self.assertEqual(f.space_before.pt, 8)
            self.assertEqual(f.space_after.pt, 0)
        self.assertTrue(articulos[1].paragraph_format.keep_with_next)
        self.assertIs(articulos[2]._p.getprevious(), doc.tables[1]._tbl)

    def test_exportacion_conserva_recursos_del_maestro_definitivo(self):
        doc = self.servicio.construir_documento(
            self.borrador, self.expediente, importe_bruto=Decimal("100"),
        )
        sec = doc.sections[0]
        medidas = (
            sec.page_width, sec.page_height, sec.top_margin, sec.bottom_margin,
            sec.left_margin, sec.right_margin, sec.header_distance, sec.footer_distance,
        )
        self.assertEqual(tuple(round(m.cm, 3) for m in medidas),
                         (21.001, 29.700, 4.501, 2.002, 2.750, 2.251, .750, .490))
        self.assertFalse(sec.different_first_page_header_footer)

        # Huellas extraídas del maestro aprobado, independientes de la plantilla derivada.
        huellas = {
            "word/media/image1.jpg": "864aea43e4749227ffa3349700685703435e89ca12fa72bc67a858be16c73cfe",
            "word/media/image2.jpeg": "01e6099aa3a4cdb2f8dba0814bceef97e58f47cba7bfb9bff283102fdd49aee0",
            "word/theme/theme1.xml": "792202f4981b2cc4e3dda5f62600bd3fe694a45937accc0ab5eda13c2cd35849",
            "word/styles.xml": "aca3d408eeab141f33de157abf5f24e9754d22eb5a375fd94527f7a99ce474a3",
        }
        archivo = BytesIO()
        doc.save(archivo)
        with ZipFile(archivo) as paquete:
            for parte, verificable in huellas.items():
                with self.subTest(parte=parte):
                    datos = paquete.read(parte)
                    if parte == "word/styles.xml":
                        # Word y python-docx serializan el mismo XML con distintas declaraciones.
                        datos = etree.tostring(etree.fromstring(datos), method="c14n")
                    self.assertEqual(sha256(datos).hexdigest(), verificable)

    def test_rechaza_total_del_borrador_distinto_del_bruto(self):
        with self.assertRaisesRegex(ComprobantesWordInconsistentesError, "importe bruto"):
            self.servicio.construir_documento(self.borrador, self.expediente, importe_bruto=Decimal("100.01"))

    def test_nc_y_nd_reconocidas_y_suma_decimal_sin_doble_inversion(self):
        comprobantes = extraer_facturas_liquidadas(
            "FAC[B]00001-00000001 01/10/2026 $ 100,00\n"
            "NC[B]00001-00000002 02/10/2026 -$ 12,00\n"
            "Nota de débito [B]00001-00000003 03/10/2026 $ 2,00"
        )
        self.assertEqual([importe_comprobante(c) for c in comprobantes], [Decimal("100"), Decimal("-12"), Decimal("2")])
        self.assertEqual(importe_comprobante(SimpleNamespace(tipo="Nota de crédito", importe=Decimal("12"))), Decimal("-12"))
        comparacion = comparar_total_facturas(total_op=Decimal("90.01"), facturas=comprobantes, tolerancia=Decimal("0"))
        self.assertEqual(comparacion.total_facturas, Decimal("90.00"))
        self.assertEqual(comparacion.estado, "INCONSISTENTE")
