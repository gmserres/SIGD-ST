from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute

from app.composition.auth import auth_service
from app.core.security import requerir_administrador, token_actual, usuario_de_sesion
from app.schemas.auth import (
    LoginCreate, TokenRead, UsuarioClaveUpdate, UsuarioCreate, UsuarioDatos, UsuarioEstadoUpdate, UsuarioRead,
)
from app.services.auth import CredencialesInvalidasError, EmailDuplicadoError, GestionUsuarioError


class RutaAutenticacion(APIRoute):
    def get_route_handler(self):
        manejar = super().get_route_handler()

        async def atender(request):
            try:
                return await manejar(request)
            except RequestValidationError as exc:
                detalle = [{campo: error[campo] for campo in ("loc", "msg", "type")} for error in exc.errors()]
                raise HTTPException(422, detalle) from None

        return atender


router = APIRouter(route_class=RutaAutenticacion)


@router.post("/login", response_model=TokenRead)
def login(data: LoginCreate):
    try:
        token, expires_in, usuario = auth_service.autenticar(data.email, data.password)
    except CredencialesInvalidasError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    return TokenRead(access_token=token, expires_in=expires_in, usuario=usuario)


@router.get("/me", response_model=UsuarioRead)
def me(usuario: Annotated[UsuarioRead, Depends(usuario_de_sesion)]):
    return usuario


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(token: Annotated[str, Depends(token_actual)]):
    auth_service.cerrar_sesion(token)


@router.post("/cambiar-clave", status_code=204)
def cambiar_clave(data: UsuarioClaveUpdate, token: Annotated[str, Depends(token_actual)]):
    try:
        auth_service.cambiar_clave_pendiente(token, data.password)
    except CredencialesInvalidasError:
        raise HTTPException(401, "La sesión es inválida o expiró.") from None
    except GestionUsuarioError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/usuarios", response_model=list[UsuarioRead])
def listar_usuarios(_admin: Annotated[UsuarioRead, Depends(requerir_administrador)]):
    return auth_service.listar_usuarios()


@router.post("/usuarios", response_model=UsuarioRead, status_code=status.HTTP_201_CREATED)
def crear_usuario(
    data: UsuarioCreate,
    admin: Annotated[UsuarioRead, Depends(requerir_administrador)],
):
    try:
        return auth_service.crear_usuario(data, admin)
    except (EmailDuplicadoError, GestionUsuarioError) as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


@router.patch("/usuarios/{usuario_id}/estado", response_model=UsuarioRead)
def actualizar_estado_usuario(
    usuario_id: str,
    data: UsuarioEstadoUpdate,
    admin: Annotated[UsuarioRead, Depends(requerir_administrador)],
):
    if usuario_id == admin.id and not data.activo:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No puede desactivar su propia cuenta.")
    try:
        return auth_service.actualizar_estado(usuario_id, data.activo, admin)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Usuario no encontrado.") from exc
    except GestionUsuarioError as exc:
        raise HTTPException(409, str(exc)) from exc


@router.get("/usuarios/historial")
def historial_usuarios(_admin: Annotated[UsuarioRead, Depends(requerir_administrador)]):
    return auth_service.historial_usuarios()


@router.put("/usuarios/{usuario_id}", response_model=UsuarioRead)
def modificar_usuario(usuario_id: str, data: UsuarioDatos, admin: Annotated[UsuarioRead, Depends(requerir_administrador)]):
    try:
        return auth_service.modificar_usuario(usuario_id, data, admin)
    except KeyError as exc:
        raise HTTPException(404, "Usuario no encontrado.") from exc
    except (EmailDuplicadoError, GestionUsuarioError) as exc:
        raise HTTPException(409, str(exc)) from exc


@router.post("/usuarios/{usuario_id}/restablecer-clave", status_code=204)
def restablecer_clave(usuario_id: str, data: UsuarioClaveUpdate, admin: Annotated[UsuarioRead, Depends(requerir_administrador)]):
    try:
        auth_service.restablecer_clave(usuario_id, data.password, admin)
    except KeyError as exc:
        raise HTTPException(404, "Usuario no encontrado.") from exc
    except GestionUsuarioError as exc:
        raise HTTPException(409, str(exc)) from exc
