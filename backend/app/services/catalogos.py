import csv
from hashlib import sha256
from io import StringIO
from uuid import uuid4

from pydantic import ValidationError
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from app.composition.expediente import session_factory
from app.infrastructure.database.models.establecimiento_model import EstablecimientoModel
from app.schemas.establecimiento import EstablecimientoCreate, EstablecimientoRead


LIMITE_CSV = 2 * 1024 * 1024
CAMPOS_CSV = {"nombre_completo", "nombre_abreviado", "tipo"}
OPCIONALES_CSV = {"clave_provincial", "cuee", "numero", "nivel", "direccion", "localidad", "ambito"}


class CodigoEstablecimientoDuplicado(ValueError):
    pass


class CatalogoService:
    def __init__(self, fabrica):
        self._fabrica = fabrica

    def listar_establecimientos(self, buscar="", incluir_inactivos=False):
        consulta = select(EstablecimientoModel)
        if not incluir_inactivos:
            consulta = consulta.where(EstablecimientoModel.activo.is_(True))
        if buscar.strip():
            consulta = consulta.where(or_(*(
                campo.icontains(buscar.strip(), autoescape=True) for campo in (
                    EstablecimientoModel.clave_provincial, EstablecimientoModel.cuee,
                    EstablecimientoModel.nombre_abreviado,
                    EstablecimientoModel.nombre_completo,
                    EstablecimientoModel.tipo,
                )
            )))
        with self._fabrica() as sesion:
            return [EstablecimientoRead.model_validate(fila) for fila in sesion.scalars(
                consulta.order_by(EstablecimientoModel.nombre_abreviado, EstablecimientoModel.clave_provincial)
            )]

    def identificar_activo(self, *, identificador=None, abreviatura=None):
        consulta = select(EstablecimientoModel.nombre_abreviado).where(EstablecimientoModel.activo.is_(True))
        criterio = (EstablecimientoModel.id == identificador if identificador else
                    EstablecimientoModel.nombre_abreviado == abreviatura)
        with self._fabrica() as sesion:
            coincidencias = sesion.scalars(consulta.where(criterio).limit(2)).all()
        if len(coincidencias) != 1:
            raise ValueError("SeleccionÃ¡ un establecimiento activo del catÃ¡logo por su cÃ³digo.")
        return coincidencias[0]

    def crear_establecimiento(self, datos):
        return self._guardar(datos.model_dump())

    def modificar(self, identificador, datos):
        campos = datos.model_dump()
        if campos.get("activo") is None:
            campos.pop("activo", None)
        return self._guardar(campos, identificador)

    def cambiar_estado(self, identificador, activo):
        return self._guardar({"activo": activo}, identificador)

    def _guardar(self, campos, identificador=None):
        try:
            with self._fabrica.begin() as sesion:
                if identificador is None:
                    fila = EstablecimientoModel(id=str(uuid4()), **campos)
                    sesion.add(fila)
                else:
                    fila = sesion.get(EstablecimientoModel, identificador, with_for_update=True)
                    if fila is None:
                        raise KeyError(identificador)
                    for campo, valor in campos.items():
                        setattr(fila, campo, valor)
                sesion.flush()
                resultado = EstablecimientoRead.model_validate(fila)
            return resultado
        except IntegrityError as exc:
            raise CodigoEstablecimientoDuplicado("El clave provincial ya estÃ¡ registrado.") from exc

    def revisar_csv(self, contenido):
        if not contenido or len(contenido) > LIMITE_CSV:
            raise ValueError("El CSV debe contener datos y pesar como mÃ¡ximo 2 MiB.")
        texto = contenido.decode("utf-8-sig")
        if not texto.strip():
            raise ValueError("El CSV no contiene datos.")
        delimitador = ";" if ";" in texto.splitlines()[0] else ","
        lector = csv.DictReader(StringIO(texto, newline=""), delimiter=delimitador, strict=True)
        columnas = lector.fieldnames or []
        if (len(set(columnas)) != len(columnas) or not CAMPOS_CSV <= set(columnas)
                or set(columnas) - CAMPOS_CSV - OPCIONALES_CSV):
            raise ValueError("Encabezados requeridos: nombre_completo, nombre_abreviado y tipo. Revisá las columnas opcionales.")
        errores = []
        filas = []
        advertencias = []
        with self._fabrica() as sesion:
            vistos = {campo: set(sesion.scalars(select(getattr(EstablecimientoModel, campo))))
                      for campo in ("clave_provincial", "cuee")}
        for numero, fila in enumerate(lector, start=2):
            if numero > 5001:
                raise ValueError("El lote puede contener hasta 5000 establecimientos.")
            try:
                if None in fila or any(valor is None for valor in fila.values()):
                    raise ValueError("Cantidad de columnas incorrecta.")
                datos = EstablecimientoCreate.model_validate(fila)
                for campo, valores in vistos.items():
                    valor = getattr(datos, campo)
                    if valor and valor in valores:
                        raise ValueError(f"{campo} duplicado en el archivo o catálogo.")
                for campo, valores in vistos.items():
                    valor = getattr(datos, campo)
                    if valor:
                        valores.add(valor)
                    else:
                        advertencias.append({"fila": numero, "mensaje": f"{campo} pendiente."})
                filas.append(datos)
            except ValidationError as exc:
                campos = ", ".join(str(error["loc"][0]) for error in exc.errors())
                errores.append({"fila": numero, "mensaje": f"Campos invÃ¡lidos: {campos}."})
            except ValueError as exc:
                errores.append({"fila": numero, "mensaje": str(exc)})
        if not filas and not errores:
            raise ValueError("El CSV no contiene filas de datos.")
        return filas, errores, advertencias

    def importar_csv(self, contenido, confirmacion=None):
        huella = sha256(contenido).hexdigest()
        if confirmacion is not None and confirmacion != huella:
            raise ValueError("El archivo cambiÃ³. ValidÃ¡ nuevamente antes de confirmar.")
        filas, errores, advertencias = self.revisar_csv(contenido)
        if confirmacion is not None and not errores:
            try:
                with self._fabrica.begin() as sesion:
                    sesion.add_all(EstablecimientoModel(id=str(uuid4()), **fila.model_dump()) for fila in filas)
                    sesion.flush()
            except IntegrityError as exc:
                raise CodigoEstablecimientoDuplicado(
                    "El catÃ¡logo cambiÃ³ durante la importaciÃ³n. No se guardÃ³ el lote. ValidÃ¡ nuevamente."
                ) from exc
        return {"validas": len(filas), "errores": errores, "huella": huella, "advertencias": advertencias,
                "vista_previa": [fila.model_dump() for fila in filas[:20]],
                "guardadas": len(filas) if confirmacion is not None and not errores else 0}


catalogo_service = CatalogoService(session_factory)
