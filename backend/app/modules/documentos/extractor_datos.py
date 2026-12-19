import re
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

import fitz


@dataclass
class FacturaExtraida:
    tipo: str
    letra: str
    numero: str
    fecha: str
    importe: Decimal


@dataclass
class RetencionExtraidaDato:
    concepto: str
    importe: Decimal


@dataclass
class DatosOPExtraidos:
    texto_extraido: str
    paginas: int
    cuit: str | None
    fecha: str | None
    orden_pago: str | None
    liquidacion: str | None
    proveedor: str | None
    fondo: str | None
    monto_total_facturas: Decimal | None
    monto_neto_pagar: Decimal | None
    importe_pago: Decimal | None
    importe_probable: Decimal | None
    importe_contexto: str | None
    facturas: list[FacturaExtraida]
    retenciones: list[RetencionExtraidaDato]
    advertencias: list[str]


def extraer_texto_pdf(ruta: Path) -> tuple[str, int, list[str]]:
    advertencias: list[str] = []

    if not ruta.exists():
        return "", 0, ["Archivo físico no encontrado."]

    if ruta.suffix.lower() != ".pdf":
        return "", 0, ["El documento no es PDF."]

    partes: list[str] = []

    try:
        with fitz.open(ruta) as doc:
            paginas = doc.page_count
            for i, pagina in enumerate(doc, start=1):
                texto = pagina.get_text("text").strip()
                if not texto:
                    advertencias.append(f"Página {i} sin texto extraíble.")
                partes.append(texto)
    except Exception as exc:
        return "", 0, [f"No se pudo leer el PDF: {exc}"]

    texto_total = "\n".join(p for p in partes if p)

    if not texto_total:
        advertencias.append("No se extrajo texto. Puede tratarse de un PDF escaneado.")

    return texto_total, paginas, advertencias


_TOKEN_MONETARIO = r"(?<!\d)(?:\d[\d., ]*\d|\d)(?!\d)"


def normalizar_importe(valor: str) -> Decimal | None:
    """Parsea montos sin float y sin confundir decimal canónico con formato AR."""
    limpio = re.sub(r"[\s\u00a0\u202f$]", "", valor).strip()
    if not limpio or not re.fullmatch(r"\d[\d.,]*", limpio):
        return None

    coma = limpio.rfind(",")
    punto = limpio.rfind(".")
    separador_decimal: str | None = None
    separador_miles: str | None = None

    if coma >= 0 and punto >= 0:
        separador_decimal = "," if coma > punto else "."
        separador_miles = "." if separador_decimal == "," else ","
    elif coma >= 0:
        cola = len(limpio) - coma - 1
        if cola in (1, 2):
            separador_decimal = ","
        elif cola == 3 and re.fullmatch(r"\d{1,3}(?:,\d{3})+", limpio):
            separador_miles = ","
        else:
            return None
    elif punto >= 0:
        cola = len(limpio) - punto - 1
        if cola in (1, 2) and not re.fullmatch(r"\d{1,3}(?:\.\d{3})+", limpio):
            separador_decimal = "."
        elif re.fullmatch(r"\d{1,3}(?:\.\d{3})+", limpio):
            separador_miles = "."
        else:
            return None

    if separador_decimal:
        entero, fraccion = limpio.rsplit(separador_decimal, 1)
        if not fraccion.isdigit() or len(fraccion) not in (1, 2):
            return None
        if separador_miles:
            grupos = entero.split(separador_miles)
            if not grupos[0].isdigit() or not 1 <= len(grupos[0]) <= 3:
                return None
            if any(len(grupo) != 3 or not grupo.isdigit() for grupo in grupos[1:]):
                return None
            entero = "".join(grupos)
        elif not entero.isdigit():
            return None
        canonico = f"{entero}.{fraccion.ljust(2, '0')}"
    elif separador_miles:
        grupos = limpio.split(separador_miles)
        if not grupos[0].isdigit() or not 1 <= len(grupos[0]) <= 3:
            return None
        if any(len(grupo) != 3 or not grupo.isdigit() for grupo in grupos[1:]):
            return None
        canonico = "".join(grupos)
    else:
        canonico = limpio

    try:
        numero = Decimal(canonico).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return None
    if numero <= 0 or numero > Decimal("1000000000"):
        return None
    return numero


def extraer_importe_por_etiqueta(texto: str, etiquetas: list[str]) -> tuple[Decimal | None, str | None]:
    for etiqueta in etiquetas:
        patron = rf"{etiqueta}\s*[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})"
        match = re.search(patron, texto, flags=re.IGNORECASE)
        if match:
            valor = normalizar_importe(match.group(1))
            if valor is not None:
                return valor, etiqueta
    return None, None


def extraer_cuit(texto: str) -> str | None:
    patron = re.search(r"\b(20|23|24|27|30|33|34)[- ]?\d{8}[- ]?\d\b", texto)
    if not patron:
        return None

    solo_digitos = re.sub(r"\D", "", patron.group(0))
    if len(solo_digitos) != 11:
        return patron.group(0)

    return f"{solo_digitos[:2]}-{solo_digitos[2:10]}-{solo_digitos[10]}"


def extraer_fecha(texto: str) -> str | None:
    match = re.search(r"Fecha\s+Emisi[oó]n\s*[:.\- ]*(?:\.|\s)*(\d{1,2}/\d{1,2}/\d{4})", texto, flags=re.IGNORECASE)
    if match:
        return match.group(1)

    patron = re.search(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b", texto)
    return patron.group(1) if patron else None


def extraer_orden_pago(texto: str) -> str | None:
    patrones = [
        r"Orden\s+de\s+Pago\s+Nro\.?\s*[:.\- ]*(?:\.|\s)*(OP\s*[A-Z0-9/\-.]+)",
        r"(?:orden\s+de\s+pago|op)\s*(?:n[°ºro.]*|nro\.?|numero)?\s*[:\-]?\s*(OP\s*[A-Z0-9/\-.]+)",
        r"\bOP\s*[:\-]?\s*([A-Z0-9/\-.]+)",
    ]

    for patron in patrones:
        match = re.search(patron, texto, flags=re.IGNORECASE)
        if match:
            valor = match.group(1).strip()
            if not valor.upper().startswith("OP"):
                valor = f"OP {valor}"
            return re.sub(r"\s+", " ", valor)

    return None


def extraer_liquidacion(texto: str) -> str | None:
    from app.domain.liquidacion_pago import normalizar_liquidacion

    rotulos = list(re.finditer(r"Liquidaci[oó]n\s+de\s+Pago\s+Nro\.?[ \t]*:?[ \t]*", texto, re.IGNORECASE))
    valores = {}
    for rotulo in rotulos:
        valor = re.match(
            r"(?:\r?\n[ \t]*)?([0-9]+[ \t]*[-/][ \t]*[0-9]+)(?=[ \t]*(?:$|[\r\n])|[ \t]+[A-Za-zÁÉÍÓÚ])",
            texto[rotulo.end():],
        )
        if not valor or not (canonico := normalizar_liquidacion(valor[1])):
            return None
        valores.setdefault(canonico, valor[1])
    return next(iter(valores.values())) if len(valores) == 1 else None


def extraer_fondo(texto: str) -> str | None:
    # Prioriza valores conocidos para evitar devolver solo ":" cuando el texto viene tabulado.
    if re.search(r"Fondo\s+Compensador", texto, flags=re.IGNORECASE):
        return "Fondo Compensador"

    match = re.search(r"Fondo\s*[:.\- ]*(.+)", texto, flags=re.IGNORECASE)
    if not match:
        return None

    valor = re.sub(r"\s+", " ", match.group(1)).strip(" :-")
    return valor[:80] if len(valor) > 2 else None


def limpiar_linea(linea: str) -> str:
    return re.sub(r"\s+", " ", linea).strip(" :-\t")


def _linea_es_etiqueta(linea: str) -> bool:
    etiquetas = [
        "cuit", "razón social", "razon social", "iva", "fondo", "rubro",
        "datos del proveedor", "detalle de liquidación", "datos del pago",
        "monto", "retención", "retencion", "orden de pago", "forma de pago",
        "número de cbu", "numero de cbu", "importe", "fecha emisión", "fecha emision"
    ]
    normal = linea.lower().strip(" :-")
    return normal in etiquetas or any(normal.startswith(e + ":") and len(normal) <= len(e) + 3 for e in etiquetas)


def extraer_proveedor(texto: str, cuit: str | None) -> str | None:
    lineas = [limpiar_linea(l) for l in texto.splitlines() if limpiar_linea(l)]

    # Caso 1: etiqueta y valor en la misma línea.
    patrones = [
        r"Raz[oó]n\s+Social\s*[:.\- ]+(.+)",
        r"(?:proveedor|beneficiario|contratista)\s*[:.\-]\s*(.+)",
        r"(?:señor(?:es)?|sr\.?|sres\.?)\s*[:\-]\s*(.+)",
    ]

    for linea in lineas:
        for patron in patrones:
            match = re.search(patron, linea, flags=re.IGNORECASE)
            if match:
                candidato = limpiar_linea(match.group(1))
                if candidato and len(candidato) > 3 and not _linea_es_etiqueta(candidato):
                    return candidato[:120]

    # Caso 2: OCR/texto tabulado deja "Razón Social" en una línea y el valor cerca.
    for idx, linea in enumerate(lineas):
        if re.fullmatch(r"Raz[oó]n\s+Social", linea, flags=re.IGNORECASE) or re.fullmatch(r"Raz[oó]n\s+Social[:.\-]*", linea, flags=re.IGNORECASE):
            for candidato in lineas[idx + 1:idx + 6]:
                if len(candidato) > 4 and not _linea_es_etiqueta(candidato) and not re.search(r"responsable|inscripto|monotributo", candidato, re.I):
                    return candidato[:120]

    # Caso 3: valor suele estar inmediatamente después del CUIT en tablas.
    if cuit:
        cuit_sin_guiones = re.sub(r"\D", "", cuit)
        for idx, linea in enumerate(lineas):
            if cuit in linea or cuit_sin_guiones in re.sub(r"\D", "", linea):
                for siguiente in lineas[idx + 1:idx + 7]:
                    if len(siguiente) > 4 and not _linea_es_etiqueta(siguiente) and not re.search(r"responsable|inscripto|monotributo|ganancias|suss", siguiente, re.I):
                        return siguiente[:120]
                for anterior in reversed(lineas[max(0, idx - 4):idx]):
                    if len(anterior) > 4 and not _linea_es_etiqueta(anterior):
                        return anterior[:120]

    return None


def extraer_retenciones(texto: str) -> list[RetencionExtraidaDato]:
    retenciones: list[RetencionExtraidaDato] = []
    patrones = [
        (rf"Retenci[oó]n\s+Ganancias\s*[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})", "Retención Ganancias"),
        (rf"Retenci[oó]n\s+Ingresos\s+Brutos\s*[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})", "Retención Ingresos Brutos"),
        (rf"Retenci[oó]n\s+Iva\s+a\s+Inscriptos\s*[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})", "Retención IVA a Inscriptos"),
        (rf"Retenci[oó]n\s+IVA\s*[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})", "Retención IVA"),
        (rf"Retenci[oó]n\s+SUSS.*?[:.\- ]*(?:\.|\s)*\$?\s*({_TOKEN_MONETARIO})", "Retención SUSS"),
    ]

    for patron, concepto in patrones:
        match = re.search(patron, texto, flags=re.IGNORECASE)
        if match:
            importe = normalizar_importe(match.group(1))
            if importe is not None:
                retenciones.append(RetencionExtraidaDato(concepto=concepto, importe=importe))

    return retenciones


def extraer_facturas_liquidadas(texto: str) -> list[FacturaExtraida]:
    facturas: list[FacturaExtraida] = []

    patron = re.compile(
        rf"(FAC|N\.?\s*[CD]\.?|NOTA\s+DE\s+(?:CR[EÉ]DITO|D[EÉ]BITO))\s*\[([A-Z])\]\s*(\d{{5}}-\d{{8}})"
        rf"\s+(\d{{1,2}}/\d{{1,2}}/\d{{4}})[ \t\r\n]+([+\-−]?)\s*\$?\s*([+\-−]?)\s*({_TOKEN_MONETARIO})",
        flags=re.IGNORECASE,
    )

    for match in patron.finditer(texto):
        codigo, letra, numero, fecha, signo, signo_tras_moneda, monto = match.groups()
        importe = normalizar_importe(monto)
        if importe is None:
            continue

        clave = re.sub(r"[.\s]", "", codigo).upper()
        credito = clave == "NC" or clave.startswith("NOTADEC")
        tipo = "Nota de crédito" if credito else "Factura" if clave == "FAC" else "Nota de débito"
        if credito or any(s in ("-", "−") for s in (signo, signo_tras_moneda)):
            importe = -abs(importe)

        facturas.append(
            FacturaExtraida(
                tipo=tipo,
                letra=letra.upper(),
                numero=numero,
                fecha=fecha,
                importe=importe,
            )
        )

    return facturas


def extraer_datos_op_desde_pdf(ruta: Path) -> DatosOPExtraidos:
    texto, paginas, advertencias = extraer_texto_pdf(ruta)

    if not texto:
        return DatosOPExtraidos(
            texto_extraido="",
            paginas=paginas,
            cuit=None,
            fecha=None,
            orden_pago=None,
            liquidacion=None,
            proveedor=None,
            fondo=None,
            monto_total_facturas=None,
            monto_neto_pagar=None,
            importe_pago=None,
            importe_probable=None,
            importe_contexto=None,
            facturas=[],
            retenciones=[],
            advertencias=advertencias,
        )

    cuit = extraer_cuit(texto)
    monto_total, contexto_total = extraer_importe_por_etiqueta(texto, ["Monto Total de Facturas", "Monto Total"])
    monto_neto, contexto_neto = extraer_importe_por_etiqueta(texto, ["Monto Neto a Pagar", "Neto a Pagar"])
    importe_pago, contexto_pago = extraer_importe_por_etiqueta(texto, ["Importe"])

    importe_probable = monto_total or importe_pago or monto_neto
    contexto = contexto_total or contexto_pago or contexto_neto

    return DatosOPExtraidos(
        texto_extraido=texto,
        paginas=paginas,
        cuit=cuit,
        fecha=extraer_fecha(texto),
        orden_pago=extraer_orden_pago(texto),
        liquidacion=extraer_liquidacion(texto),
        proveedor=extraer_proveedor(texto, cuit),
        fondo=extraer_fondo(texto),
        monto_total_facturas=monto_total,
        monto_neto_pagar=monto_neto,
        importe_pago=importe_pago,
        importe_probable=importe_probable,
        importe_contexto=contexto,
        facturas=extraer_facturas_liquidadas(texto),
        retenciones=extraer_retenciones(texto),
        advertencias=advertencias,
    )
