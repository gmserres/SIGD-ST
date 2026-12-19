from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.api.catalogos import router as catalogos_router
from app.api.decisiones import router as decisiones_router
from app.api.disposiciones import router as disposiciones_router
from app.api.expedientes import router as expedientes_router
from app.api.proveedores import router as proveedores_router
from app.api.selecciones_proveedor import router as selecciones_proveedor_router
from app.api.solicitudes import router as solicitudes_router
from app.api.mesa_control import router as mesa_control_router
from app.api.sistema import router as sistema_router
from app.api.auth import router as auth_router
from app.api.contrataciones import router as contrataciones_router
from app.core.settings import APP_STATE, APP_VERSION, STORAGE_DIR
from app.core.security import autorizar_operacion
from app.domain.finalizacion_expediente import ExpedienteTerminalError
from app.domain.expediente import NumeroInternoRequeridoError
from app.core.actor_context import iniciar_contexto_actor, finalizar_contexto_actor
from app.composition.expediente import session_factory
from app.infrastructure.database.repositories.historial_expediente_postgres_repository import (
    PostgresHistorialExpedienteRepository,
)
from app.infrastructure.database.persistence.historial_transaccional import (
    registrar_hooks_historial_transaccional,
)
from app.services.historial import historial_service

@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Avoid database side effects during module import in tests and tooling.
    historial_service.configurar_persistencia(
        PostgresHistorialExpedienteRepository(session_factory)
    )
    registrar_hooks_historial_transaccional()
    try:
        yield
    finally:
        historial_service.configurar_persistencia(None)


app = FastAPI(
    title="SIGD-ST API",
    version=APP_VERSION,
    description="API Alfa del Sistema Inteligente de Gestión Documental",
    lifespan=lifespan,
)


@app.middleware("http")
async def contexto_actor_request(request: Request, call_next):
    token = iniciar_contexto_actor()
    try:
        return await call_next(request)
    finally:
        finalizar_contexto_actor(token)


@app.exception_handler(ExpedienteTerminalError)
@app.exception_handler(NumeroInternoRequeridoError)
def expediente_terminal_handler(
    _request: Request, exc: ExpedienteTerminalError | NumeroInternoRequeridoError
) -> JSONResponse:
    return JSONResponse(status_code=409, content={"detail": str(exc)})

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

STORAGE_DIR.mkdir(parents=True, exist_ok=True)

app.include_router(sistema_router, prefix="/sistema", tags=["Sistema"])
app.include_router(auth_router, prefix="/auth", tags=["Autenticación"])
app.include_router(contrataciones_router, prefix="/contrataciones", tags=["Contrataciones"], dependencies=[Depends(autorizar_operacion)])
proteccion = [Depends(autorizar_operacion)]
app.include_router(expedientes_router, prefix="/expedientes", tags=["Expedientes"], dependencies=proteccion)
app.include_router(proveedores_router, prefix="/proveedores", tags=["Proveedores"], dependencies=proteccion)
app.include_router(decisiones_router, prefix="/decisiones", tags=["Decisiones"], dependencies=proteccion)
app.include_router(
    disposiciones_router,
    prefix="/disposiciones",
    tags=["Disposiciones"],
    dependencies=proteccion,
)
app.include_router(solicitudes_router, prefix="/solicitudes", tags=["Solicitudes"], dependencies=proteccion)
app.include_router(mesa_control_router, prefix="/mesa-control", tags=["Mesa de Control"], dependencies=proteccion)
app.include_router(
    selecciones_proveedor_router,
    prefix="/expedientes",
    tags=["Selección de Proveedor"],
    dependencies=proteccion,
)
app.include_router(catalogos_router, prefix="/catalogos", tags=["Catálogos"], dependencies=proteccion)


@app.get("/")
def healthcheck():
    return {"sistema": "SIGD-ST", "estado": APP_STATE, "version": APP_VERSION}
