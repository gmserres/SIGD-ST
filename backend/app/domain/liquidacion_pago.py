import re


def normalizar_liquidacion(valor: str | None) -> str | None:
    if not isinstance(valor, str):
        return None
    directo = re.fullmatch(r"([1-9][0-9]{3})\s*-\s*([0-9]{1,18})", valor.strip())
    inverso = re.fullmatch(r"([0-9]{1,18})\s*/\s*([1-9][0-9]{3})", valor.strip())
    if directo:
        ejercicio, numero = directo.groups()
    elif inverso:
        numero, ejercicio = inverso.groups()
    else:
        return None
    return f"{ejercicio}-{int(numero)}" if int(numero) else None
