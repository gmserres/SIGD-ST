
from copy import deepcopy
from dataclasses import dataclass
from decimal import Decimal
from itertools import groupby
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, Cm
from docx.table import Table
from docx.text.paragraph import Paragraph
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from app.services.disposiciones import disposicion_service
from app.composition.expediente import expediente_service
from app.services.historial import historial_service
from app.services.template_engine import formatear_moneda
from app.modules.documentos.extractor_datos import normalizar_importe


# Derivada de DISPOSICION_OFICIAL_FC_2026_BASE(1).docx. Conserva la
# configuración de página y el membrete del maestro con campos de presentación.
PLANTILLA_PRESENTACION = Path(__file__).resolve().parents[3] / "storage/templates/disposicion_fc_presentacion.docx"
ARTICULO = re.compile(r"^(ART[ÍI]CULO\s+([1-5])\s*[°ºo]?\s*[.:-]?)\s*", re.IGNORECASE)


class ComprobantesWordInconsistentesError(ValueError):
    pass


@dataclass(frozen=True)
class WordDefinitivo:
    ruta: Path
    texto: str


class DisposicionDocxService:
    """Aplica la presentación institucional al texto aprobado por el circuito FC."""

    def __init__(self, export_dir: Path) -> None:
        self._export_dir = export_dir.resolve()

    def generar_docx(
        self,
        expediente_id: str,
        documento_op_id: str | None = None,
    ) -> Path:
        if documento_op_id is None:
            documento_op_id = (
                disposicion_service.resolver_documento_op_legacy(
                    expediente_id
                )
            )
        expediente = expediente_service.obtener(expediente_id)
        borrador = disposicion_service.obtener_exportable(
            expediente_id, documento_op_id
        )

        doc = self.construir_documento(borrador, expediente)

        out_dir = self._export_dir / expediente_id / documento_op_id
        out_dir.mkdir(parents=True, exist_ok=True)
        safe_numero = re.sub(r"[^0-9A-Za-z_-]+", "_", expediente.numero_disposicion or expediente_id)
        salida = out_dir / f"DISPOSICION_{safe_numero}.docx"
        doc.save(salida)

        historial_service.registrar(
            expediente_id,
            "DISPOSICION_DOCX_GENERADA",
            documento_op_id=documento_op_id,
            detalle=(
                f"Documento OP: {documento_op_id} | "
                f"Archivo generado: {salida.name}"
            ),
        )
        return salida

    def generar_docx_definitivo(
        self,
        expediente_id: str,
        documento_op_id: str,
        id_disposicion: str,
        numero_disposicion: str,
        borrador,
        *,
        importe_bruto: Decimal | None = None,
    ) -> WordDefinitivo:
        expediente = expediente_service.obtener(expediente_id)
        doc = self._componer_definitivo(borrador, expediente, numero_disposicion, importe_bruto)
        texto = self._texto_del_word(doc)
        out_dir = self._export_dir / expediente_id / documento_op_id / "definitivas"
        out_dir.mkdir(parents=True, exist_ok=True)
        salida = out_dir / f"{id_disposicion}.docx"
        with NamedTemporaryFile(dir=out_dir, suffix=".tmp", delete=False) as temporal:
            pendiente = Path(temporal.name)
        try:
            doc.save(pendiente)
            pendiente.replace(salida)
        finally:
            pendiente.unlink(missing_ok=True)
        return WordDefinitivo(salida, texto)

    def vista_previa_definitiva(self, borrador, expediente, numero_disposicion: str) -> str:
        return self._texto_del_word(self._componer_definitivo(borrador, expediente, numero_disposicion))

    def _componer_definitivo(self, borrador, expediente, numero_disposicion, importe_bruto=None):
        definitivo = borrador.model_copy(update={
            "numero_disposicion": numero_disposicion,
            "visto": borrador.visto.replace("____/____", numero_disposicion),
            "considerando": borrador.considerando.replace(
                "____/____", numero_disposicion
            ),
            "dispone": borrador.dispone.replace(
                "____/____", numero_disposicion
            ),
        })
        return self.construir_documento(definitivo, expediente, numero_disposicion, importe_bruto=importe_bruto)

    def construir_documento(
        self, borrador, expediente,
        numero_disposicion: str | None = None,
        *,
        importe_bruto: Decimal | None = None,
    ):
        doc = Document(PLANTILLA_PRESENTACION)
        formatos = {p.text: deepcopy(p._p.pPr) for p in doc.paragraphs}
        for p in doc.paragraphs:
            p._p.getparent().remove(p._p)

        total = None
        numero = numero_disposicion or getattr(borrador, "numero_disposicion", None) or "____/____"
        for seccion, considerando in ((borrador.visto, False), (borrador.considerando, True), (borrador.dispone, False)):
            lineas = iter(seccion.splitlines())
            linea = next(lineas, None)
            while linea is not None:
                texto = linea.strip()
                linea = next(lineas, None)
                if texto.startswith("|"):
                    tabla = [texto]
                    while linea is not None and linea.strip().startswith("|"):
                        tabla.append(linea.strip())
                        linea = next(lineas, None)
                    total_tabla = self._agregar_tabla_markdown(doc, tabla)
                    if total_tabla is not None:
                        total = total_tabla
                elif texto and not re.match(r"^(?:DISPOSICI[ÓO]N\s+N[°º.]|EXPEDIENTE:)", texto.replace("**", ""), re.I):
                    self._agregar_parrafo(doc, texto, formatos, considerando=considerando)

        if importe_bruto is not None and total != importe_bruto:
            obtenido = formatear_moneda(total) if total is not None else "no disponible"
            raise ComprobantesWordInconsistentesError(
                f"El total de comprobantes del borrador ({obtenido}) no coincide con el importe bruto "
                f"de la Liquidación de Pago ({formatear_moneda(importe_bruto)}). Revise los comprobantes antes de emitir."
            )
        self._agregar_parrafo(doc, f"DISPOSICIÓN N° {numero}", formatos, identificacion=True)
        self._agregar_parrafo(doc, f"EXPEDIENTE: {expediente.numero_interno}", formatos, identificacion=True)
        return doc

    def _texto_del_word(self, doc) -> str:
        """Proyecta los bloques del Word al formato que consulta Expediente Inteligente."""
        def texto_parrafo(p):
            trozos = []
            for negrita, runs in groupby(p.runs, key=lambda r: bool(r.bold)):
                texto = "".join(r.text for r in runs)
                if negrita and texto.strip():
                    limpio = texto.strip()
                    texto = texto.replace(limpio, f"**{limpio}**", 1)
                trozos.append(texto)
            return "".join(trozos)

        bloques = []
        for elemento in doc._element.body:
            if elemento.tag == qn("w:p"):
                bloques.append(texto_parrafo(Paragraph(elemento, doc)))
            elif elemento.tag == qn("w:tbl"):
                tabla = Table(elemento, doc)
                filas = [[texto_parrafo(celda.paragraphs[0]).replace("|", r"\|") for celda in fila.cells]
                         for fila in tabla.rows]
                if len(tabla.columns) == 2:
                    # La tabla económica del artículo 2 no tiene encabezado en Word.
                    filas.insert(0, ["", ""])
                filas.insert(1, ["---"] * (len(tabla.columns) - 1) + ["---:"])
                bloques.append("\n".join("| " + " | ".join(celdas) + " |" for celdas in filas))
        return "\n\n".join(bloques)

    def _agregar_parrafo(self, doc: Document, texto: str, formatos, *, identificacion=False, considerando=False) -> None:
        p = doc.add_paragraph()
        limpio = texto.replace("**", "")
        es_cuerpo_consejeros = limpio.upper() in {
            "EL CUERPO DE CONSEJEROS ESCOLARES",
            "EL CUERPO DE CONSEJEROS ESCOLARES DEL DISTRITO DE GENERAL ALVARADO",
        }
        titulo = es_cuerpo_consejeros or limpio.upper() in {"CONSIDERANDO:", "DISPONE"}
        articulo = ARTICULO.match(limpio)
        rol = ("identificacion" if identificacion else "fecha" if re.fullmatch(r".+?, .+?, [0-9]{1,2} de [a-z]+ de [0-9]{4}", limpio, re.IGNORECASE)
               else "titulo" if titulo else "articulo" if articulo else "cuerpo")
        p._p.insert(0, deepcopy(formatos[rol]))
        formato = p.paragraph_format
        formato.widow_control = True
        formato.keep_with_next = titulo or limpio == "Por ello," or bool(articulo and articulo[2] == "2")
        es_inicio_identificacion = identificacion and limpio.startswith("DISPOSICIÓN")
        if titulo or identificacion:
            formato.keep_together = True
            formato.space_before = Pt(0 if limpio.upper() == "DISPONE" or (identificacion and not es_inicio_identificacion) else 12)
            formato.space_after = Pt(0 if es_cuerpo_consejeros or es_inicio_identificacion else 12)
            if es_inicio_identificacion:
                formato.keep_with_next = True
        elif considerando:
            formato.space_after = Pt(6)
        elif rol == "fecha":
            formato.space_after = Pt(12)
        if articulo:
            # El espacio anterior al artículo 3 queda después de la tabla del artículo 2.
            if articulo[2] != "1":
                formato.space_before = Pt(8)
            formato.left_indent = formato.first_line_indent = Cm(0)
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.add_run(articulo[1]).bold = True
            texto = " " + re.sub(r"^\*\*", "", texto).removeprefix(articulo[1]).lstrip("* ")
        partes = texto.split("**")
        for i, parte in enumerate(partes):
            if not parte:
                continue
            prefijo_visto = i == 0 and parte.startswith("VISTO")
            if prefijo_visto:
                p.add_run("VISTO").bold = True
                parte = parte[5:]
            run = p.add_run(parte)
            run.font.size = Pt(12)
            run.bold = bool(i % 2 or titulo or identificacion)
        for run in p.runs:
            run.font.size = Pt(12)

    def _agregar_tabla_markdown(self, doc: Document, lineas: list[str]) -> Decimal | None:
        filas = [[c.strip().replace("**", "").replace(r"\|", "|")
                  for c in re.split(r"(?<!\\)\|", linea[1:-1])]
                 for linea in lineas if set(linea) - set("|:- ")]
        if not filas or len(filas[0]) not in (2, 3):
            return None
        cantidad = len(filas[0])
        comprobantes = cantidad == 3
        if any(len(fila) != cantidad for fila in filas):
            raise ComprobantesWordInconsistentesError("Revise las columnas de la tabla de la disposición.")
        total = None
        datos = filas[1:]
        if comprobantes:
            datos = [fila for fila in datos if fila[0].casefold() != "total"]
            importes = []
            for fila in datos:
                monto = normalizar_importe(fila[-1].replace("-", "").replace("−", ""))
                if monto is not None:
                    importes.append(-monto if "-" in fila[-1] or "−" in fila[-1] else monto)
            if datos and len(importes) == len(datos):
                total = sum(importes, Decimal("0.00"))
                monto_total = ("-" if total < 0 else "") + formatear_moneda(abs(total))
                datos.append(["TOTAL", "", monto_total])
            datos = [["Comprobante", "Fecha", "Importe"], *datos]
        tabla = doc.add_table(rows=0, cols=cantidad)
        tabla.alignment = WD_TABLE_ALIGNMENT.CENTER
        tabla.autofit = False
        anchos = (6, 3, 3.4) if comprobantes else (7, 6)
        for columna, ancho in zip(tabla.columns, anchos):
            columna.width = Cm(ancho)
        self._set_table_borders(tabla, visible=False)
        for i, fila in enumerate(datos):
            row = tabla.add_row()
            props = row._tr.get_or_add_trPr()
            props.append(OxmlElement("w:cantSplit"))
            encabezado = comprobantes and i == 0
            if encabezado:
                props.append(OxmlElement("w:tblHeader"))
            es_total = comprobantes and fila[0] == "TOTAL"
            neto = not comprobantes and fila[0].casefold().startswith(("monto neto", "importe neto"))
            for j, (celda, val) in enumerate(zip(row.cells, fila)):
                celda.width = Cm(anchos[j])
                align = WD_ALIGN_PARAGRAPH.RIGHT if j == cantidad - 1 else WD_ALIGN_PARAGRAPH.LEFT
                self._set_cell_text(celda, val, bold=encabezado or es_total or neto, align=align, size=14 if neto else 11)
                celda.paragraphs[0].paragraph_format.keep_with_next = (
                    encabezado or (not comprobantes and i < len(datos) - 1)
                    or (total is not None and i == len(datos) - 2)
                )
                if es_total:
                    bordes = OxmlElement("w:tcBorders")
                    borde = OxmlElement("w:top")
                    borde.set(qn("w:val"), "single")
                    borde.set(qn("w:sz"), "4")
                    bordes.append(borde)
                    celda._tc.get_or_add_tcPr().append(bordes)
        return total

    def _set_cell_text(self, cell, text: str, *, bold: bool, align, size: int) -> None:
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        p = cell.paragraphs[0]
        p.alignment = align
        p.paragraph_format.space_after = Pt(0)
        run = p.add_run(text)
        run.font.size = Pt(size)
        run.bold = bold

    def _set_table_borders(self, table, visible: bool = True) -> None:
        tbl = table._tbl
        tblPr = tbl.tblPr
        borders = tblPr.first_child_found_in("w:tblBorders")
        if borders is None:
            borders = OxmlElement("w:tblBorders")
            tblPr.append(borders)
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            tag = "w:" + edge
            element = borders.find(qn(tag))
            if element is None:
                element = OxmlElement(tag)
                borders.append(element)
            element.set(qn("w:val"), "single" if visible else "nil")
            element.set(qn("w:sz"), "4")
            element.set(qn("w:space"), "0")
            element.set(qn("w:color"), "auto")
