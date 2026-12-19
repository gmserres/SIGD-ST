from re import fullmatch
from struct import unpack_from
from zlib import crc32

import fitz

LIMITE_PNG = 10 * 1024 * 1024
FIRMA_PNG = b"\x89PNG\r\n\x1a\n"


def extraer_id_suna(nombre: str) -> str:
    coincidencia = fullmatch(r"SUNA_([0-9]{1,20})(?: \([1-9][0-9]{0,8}\))?\.png", nombre)
    if not coincidencia:
        raise ValueError("El nombre debe tener el formato SUNA_[ID].png.")
    return coincidencia[1]


def validar_png(contenido: bytes) -> None:
    if len(contenido) > LIMITE_PNG or not contenido.startswith(FIRMA_PNG):
        raise ValueError("El respaldo debe ser un PNG válido de hasta 10 MiB.")
    posicion = len(FIRMA_PNG)
    hubo_datos = False
    while posicion + 12 <= len(contenido):
        longitud, tipo = unpack_from(">I4s", contenido, posicion)
        fin = posicion + 8 + longitud
        if fin + 4 > len(contenido):
            break
        if crc32(contenido[posicion + 4:fin]) != unpack_from(">I", contenido, fin)[0]:
            break
        if posicion == len(FIRMA_PNG):
            if tipo != b"IHDR" or longitud != 13:
                break
            ancho, alto = unpack_from(">II", contenido, posicion + 8)
            if not ancho or not alto or ancho * alto > 32_000_000:
                break
        if tipo == b"IDAT":
            hubo_datos = True
        if tipo == b"IEND":
            if longitud or not hubo_datos or fin + 4 != len(contenido):
                break
            try:
                fitz.Pixmap(contenido)
                return
            except (ValueError, RuntimeError):
                break
        posicion = fin + 4

    raise ValueError("El archivo no contiene un PNG íntegro y legible.")
