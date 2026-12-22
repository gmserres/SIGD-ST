"""Recuperación excepcional de un administrador existente desde consola autorizada."""
from argparse import ArgumentParser
from getpass import getpass

from app.composition.auth import auth_service
from app.services.auth import GestionUsuarioError


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("usuario_id")
    parser.add_argument("--referencia", required=True, help="Referencia no sensible del incidente y del operador técnico")
    args = parser.parse_args()
    referencia = args.referencia.strip()
    if not referencia or len(referencia) > 255:
        parser.error("La referencia debe contener entre 1 y 255 caracteres.")
    clave = getpass("Contraseña temporal: ")
    if clave != getpass("Repetir contraseña temporal: ") or not 12 <= len(clave) <= 1024:
        parser.error("Las contraseñas deben coincidir y tener entre 12 y 1024 caracteres.")
    try:
        auth_service.restablecer_clave(args.usuario_id, clave, referencia=referencia)
    except (KeyError, GestionUsuarioError) as exc:
        raise SystemExit("No se pudo recuperar la cuenta de administrador indicada.") from exc
    print("Recuperación registrada. La cuenta debe cambiar la contraseña temporal al ingresar.")


if __name__ == "__main__":
    main()
