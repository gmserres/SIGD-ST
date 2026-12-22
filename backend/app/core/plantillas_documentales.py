"""Referencias a los recursos que usa el generador de disposiciones FC."""
from pathlib import Path

_DIRECTORIO_PLANTILLAS = Path(__file__).resolve().parents[3] / "storage" / "templates"
PLANTILLA_TEXTO_FC = _DIRECTORIO_PLANTILLAS / "disposicion_fc_v2026.md"
VERSION_TEXTO_FC = "Disposición FC 2026.2"
# Modelo de presentación derivado del maestro Word institucional.
PLANTILLA_PRESENTACION = _DIRECTORIO_PLANTILLAS / "disposicion_fc_presentacion.docx"


def catalogo_plantillas_documentales():
    recursos = (
        (PLANTILLA_TEXTO_FC, "Modelo textual", VERSION_TEXTO_FC),
        (PLANTILLA_PRESENTACION, "Modelo de presentación Word", None),
    )
    return [{
        "denominacion": "Disposición de Fondo Compensador",
        "documento": "Disposición",
        "fondo": "Fondo Compensador",
        "estado": "Implementada" if all(ruta.is_file() for ruta, _, _ in recursos) else "Recursos incompletos",
        "formato_salida": "DOCX",
        "responsable": "Secretaría Técnica",
        "recursos": [
            {"identificador": ruta.name, "funcion": funcion, "version": version}
            for ruta, funcion, version in recursos
        ],
    }]
