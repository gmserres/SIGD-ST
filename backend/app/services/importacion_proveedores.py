import csv
from collections import Counter
from dataclasses import dataclass, replace
from enum import StrEnum
from hashlib import sha256
from io import StringIO

from app.domain.proveedor import normalizar_cuit, normalizar_razon_social, validar_cuit
from app.repositories.proveedor_repository import ProveedorRepository
from app.schemas.auth import UsuarioRead

LIMITE_CSV = 2 * 1024 * 1024
LIMITE_FILAS = 5000


class EstadoFila(StrEnum):
    NUEVO = "nuevo"
    SIN_DIFERENCIAS = "sin_diferencias"
    RAZON_SOCIAL_DISTINTA = "razon_social_distinta"
    INACTIVO = "inactivo"
    INVALIDO = "invalido"
    DUPLICADO = "duplicado"
    INCORPORADO = "incorporado"


@dataclass
class FilaProveedorCSV:
    fila: int
    cuit: str
    razon_social: str
    estado: EstadoFila = EstadoFila.NUEVO
    mensaje: str | None = None
    razon_social_vigente: str | None = None


def leer_csv_sicoince(contenido: bytes) -> list[FilaProveedorCSV]:
    if not contenido or len(contenido) > LIMITE_CSV:
        raise ValueError("El CSV debe contener datos y pesar como máximo 2 MiB.")
    lector = csv.reader(StringIO(contenido.decode("utf-8-sig"), newline=""), delimiter=";", strict=True)
    columnas = [columna.strip().casefold() for columna in next(lector, [])]
    if len(columnas) != 2 or set(columnas) != {"cuit", "razon social"}:
        raise ValueError("El CSV de SICOINCE debe usar punto y coma y los encabezados Cuit y Razon Social.")
    indice_cuit, indice_razon = columnas.index("cuit"), columnas.index("razon social")
    filas = []
    conteo_cuit: Counter[str] = Counter()
    while True:
        numero = lector.line_num + 1
        fila = next(lector, None)
        if fila is None:
            break
        if not any(celda.strip() for celda in fila):
            continue
        if len(filas) == LIMITE_FILAS:
            raise ValueError("El CSV admite hasta 5000 filas de datos por lote.")
        if len(fila) != 2:
            filas.append(FilaProveedorCSV(numero, "", "", EstadoFila.INVALIDO, "Cantidad de columnas incorrecta."))
            continue
        cuit, razon_social = fila[indice_cuit].strip(), fila[indice_razon].strip()
        try:
            cuit = normalizar_cuit(cuit)
            conteo_cuit[cuit] += 1
            validar_cuit(cuit)
            razon_social = normalizar_razon_social(razon_social)
            if "\0" in razon_social:
                raise ValueError("La razón social contiene un carácter no admitido.")
        except ValueError as exc:
            filas.append(FilaProveedorCSV(numero, cuit, razon_social, EstadoFila.INVALIDO, str(exc)))
            continue
        filas.append(FilaProveedorCSV(numero, cuit, razon_social))

    if not filas:
        raise ValueError("El CSV no contiene filas de datos.")
    return [
        replace(fila, estado=EstadoFila.DUPLICADO, mensaje="El CUIT se repite en el archivo.")
        if fila.estado == EstadoFila.NUEVO and conteo_cuit[fila.cuit] > 1 else fila
        for fila in filas
    ]


def importar_sicoince(
    repositorio: ProveedorRepository, contenido: bytes, actor: UsuarioRead, confirmacion: str | None,
) -> dict:
    huella = sha256(contenido).hexdigest()
    if confirmacion is not None and confirmacion != huella:
        raise ValueError("El archivo cambió. Revisalo nuevamente antes de confirmar.")
    filas = leer_csv_sicoince(contenido)
    validas = {fila.cuit: fila.razon_social for fila in filas if fila.estado == EstadoFila.NUEVO}
    if confirmacion is not None and len(validas) != len(filas):
        raise ValueError("Corregí los registros inválidos o duplicados antes de confirmar.")
    existentes, incorporados = repositorio.revisar_importacion(
        validas, actor=actor, lote=huella if confirmacion is not None else None,
    )
    for fila in filas:
        if fila.estado != EstadoFila.NUEVO:
            continue
        if fila.cuit in incorporados:
            fila.estado = EstadoFila.INCORPORADO
            continue
        proveedor = existentes.get(fila.cuit)
        if proveedor is None:
            continue
        fila.razon_social_vigente = proveedor.razon_social
        if not proveedor.activo:
            fila.estado = EstadoFila.INACTIVO
            fila.mensaje = "El proveedor está inactivo. Si corresponde, revisá su reactivación en el maestro."
        elif proveedor.razon_social != fila.razon_social:
            fila.estado = EstadoFila.RAZON_SOCIAL_DISTINTA
            fila.mensaje = "La razón social difiere del maestro. Revisala desde la edición del proveedor."
        else:
            fila.estado = EstadoFila.SIN_DIFERENCIAS

    cantidades = Counter(fila.estado for fila in filas)
    observadas = cantidades[EstadoFila.RAZON_SOCIAL_DISTINTA] + cantidades[EstadoFila.INACTIVO]
    errores = cantidades[EstadoFila.INVALIDO] + cantidades[EstadoFila.DUPLICADO]
    return {
        "huella": huella, "filas": filas, "cantidades": {estado: cantidades[estado] for estado in EstadoFila},
        "incorporadas": len(incorporados), "omitidas": cantidades[EstadoFila.SIN_DIFERENCIAS] + observadas,
        "observadas": observadas, "errores": errores, "confirmada": confirmacion is not None,
    }
