# ADM-01-D1 · Administración de Usuarios

Implementación sobre `afeb92ba7d105ba15c6d0ece6832d9305903bcf5` en `codex/adm-01`. **ADM-01-D1 cerrada técnica y funcionalmente.** Secretaría Técnica otorgó conformidad definitiva a DF-ADM-07 a DF-ADM-12. Las decisiones DF-ADM-13 a DF-ADM-17 siguen vigentes para Plantillas, pendiente de instrucción funcional. La integración se reserva para ADM-01-E.

## Conformidad y ajustes visuales

La revisión manual aprobó altas, modificaciones, roles y revocación de sesiones, restricciones de acceso, deshabilitación y rehabilitación, restablecimiento con cambio obligatorio y auditoría de los cambios. La protección concurrente del último administrador y la recuperación excepcional cuentan con la evidencia técnica previa. En el registro disponible, los ajustes visuales pendientes se concentraron en el espaciado de formularios y el historial de Usuarios.

Los formularios de gestión dejan 7 px de separación en su cuadrícula de etiqueta y campo. El historial separa las actuaciones y diferencia el encabezado del detalle expandido. La presentación de valores anteriores y posteriores queda como referencia para una futura mejora transversal de auditoría.

El 22/12/2026 Secretaría Técnica aprobó visualmente los formularios de alta y restablecimiento, y el historial compacto y expandido. Las observaciones visuales de D1 quedaron resueltas.

Como evidencia complementaria, se recuperó la cuenta sintética administradora en el entorno aislado mediante contraseña temporal con cambio obligatorio. Se conservaron los 7 usuarios y las 16 actuaciones anteriores. La actuación 17, `RECUPERACION_TECNICA`, quedó registrada y se verificó su lectura con responsable, motivo y valores anterior y registrado, sin credenciales visibles.

Después de los ajustes visuales pasaron 9 pruebas dirigidas de backend, incluidas las integraciones con PostgreSQL aislado, 76 pruebas frontend, typecheck, build y `git diff --check`. Se confirmó Alembic `20261217_0038`. Las pruebas comprobaron que la auditoría y su respuesta autenticada excluyen credenciales y los campos de contraseña, hash y token. Chrome al 100 % verificó el formulario y el historial desplegado a 1920 × 1080 y 1366 × 768. Las capturas finales están en la carpeta de visualizaciones `ADM-01-D1-final`.

## Operaciones y permisos

Administración → Usuarios y plantillas muestra a Administrador el listado, la búsqueda, el alta, la modificación, el restablecimiento y los cambios de estado con confirmación. El historial presenta las actuaciones y sus responsables. Las cuentas se deshabilitan conservando UUID y referencias previas. Se mantiene el control de autobaja existente.

| Rol existente | Permisos en D1 y circuitos actuales |
| --- | --- |
| Administrador | Gestiona y consulta usuarios y su historial. Mantiene el acceso general y las responsabilidades contractuales vigentes. |
| Secretaría Técnica | Mantiene el acceso general y las responsabilidades contractuales vigentes. Las operaciones de usuarios exigen Administrador. |
| Operador | Consulta y ejecuta escrituras permitidas por la matriz vigente, con exclusión de actos reservados y controles específicos por endpoint. |
| Consulta | Accede a las lecturas habilitadas por los routers existentes. |

El servidor controla todos los permisos. El campo `cambio_clave_pendiente` restringe el acceso a la sesión, al cambio obligatorio y a la salida. Las cuentas preexistentes mantienen su acceso inicial tras migrar. Las altas administrativas, la inicialización técnica y los restablecimientos exigen sustituir la contraseña temporal. Los cambios de rol y estado y el restablecimiento revocan sesiones anteriores en la misma transacción del cambio; la rehabilitación permite iniciar una sesión nueva. El cambio obligatorio también revoca las sesiones con la credencial anterior y requiere autenticarse nuevamente.

Un bloqueo transaccional de PostgreSQL serializa altas, cambios de estado, cambios de rol y recuperación. Se revalida el administrador responsable dentro de la operación. Deshabilitar o cambiar el rol de la última cuenta de Administrador habilitada se rechaza. El inicio de sesión usa el mismo bloqueo de fila que los cambios de rol, estado y credenciales.

La revisión `20261217_0038` agrega el indicador de cambio pendiente y el historial de usuarios de solo inserción. El historial registra ID del responsable cuando corresponde, ID afectado, operación, fecha y datos identificatorios y de estado. Las operaciones de consola registran una referencia al incidente técnico. Los secretos no forman parte de los snapshots ni de las respuestas de validación de autenticación.

## Recuperación excepcional de acceso

Un operador técnico autorizado, desde la consola de la instalación y con la configuración verificada de PostgreSQL, identifica el UUID de una cuenta Administrador existente mediante los procedimientos autorizados de la instalación. Ejecuta desde backend:

```text
python -m app.commands.recuperar_administrador UUID --referencia "INCIDENTE-123 operador técnico asignado"
```

La referencia debe identificar el incidente y al operador técnico, sin incluir secretos. El comando pide la contraseña temporal dos veces sin mostrarla. Reactiva la cuenta Administrador indicada si estaba deshabilitada, revoca sus sesiones y deja pendiente el cambio obligatorio. Validar el acceso con la credencial temporal, reemplazarla e ingresar nuevamente. Corroborar la actuación «Recuperación técnica» y su referencia en el historial. El procedimiento solo opera sobre una cuenta Administrador existente y usa los canales de acceso de la instalación.

## Protocolo de validación manual

1. Abrir `http://127.0.0.1:5179` con la cuenta sintética `adm01d1@example.invalid`. Completar el cambio inicial e ingresar nuevamente. Abrir Administración → Usuarios y plantillas. El backend local responde en el puerto 8017 y usa la base aislada `sigdst_adm01d1_validation`.
2. Crear un operador sintético y verificar el cambio al primer ingreso en otra sesión. Modificar su nombre y confirmar que su UUID permanece. Cambiar su rol y comprobar que su sesión anterior deja de operar.
3. Deshabilitar, probar rechazo de autenticación, rehabilitar e ingresar con una nueva sesión. Probar el bloqueo al intentar cambiar el rol del último administrador habilitado. Conservar una cuenta administradora disponible durante la validación.
4. Restablecer la contraseña de la cuenta sintética y repetir el cambio obligatorio. Revisar el historial de alta, cambio de datos, rol, estados y restablecimiento. Comprobar desde un rol sin permisos que la vista de gestión no está disponible.

Las contraseñas temporales para uso institucional deben entregarse por un canal controlado. Se recomienda generar credenciales temporales aleatorias. N-01 permanece abierta y DI-001 vigente.

## Evidencia

- En la regresión integral previa a los ajustes visuales pasaron 744 pruebas backend con PostgreSQL aislado, 76 frontend, typecheck, build y `git diff --check`. El build conserva los avisos conocidos de `lucide-react`.
- Chrome al 100 % en 1920 × 1080 y 1366 × 768 contra el backend aislado. Se verificaron alta, búsqueda, auditoría, cambio obligatorio al primer ingreso, acceso de un operador y deshabilitación. La regresión de Administración con API simulada cubrió los cuatro roles y la continuidad de navegación.
- La migración se aplicó tanto a la base aislada de regresión desde `20261217_0037` como a una instalación manual nueva. Las pruebas de PostgreSQL comprueban el ciclo administrativo por API, la recuperación técnica, el bloqueo de permisos, el ID estable y el resultado concurrente sobre los administradores.
- Las capturas se guardaron bajo `ADM-01-D1` en las visualizaciones. Los formularios se capturaron antes de ingresar credenciales temporales.

## Archivos principales

[API de autenticación](../backend/app/api/auth.py) · [Servicio de usuarios](../backend/app/services/auth.py) · [Autorización](../backend/app/core/security.py) · [Modelo](../backend/app/infrastructure/database/models/usuario_model.py) · [Migración](../backend/migrations/versions/20261217_0038_administracion_usuarios.py) · [Recuperación](../backend/app/commands/recuperar_administrador.py) · [Usuarios en Administración](../frontend/src/components/UsuariosAdmin.tsx) · [Primer ingreso](../frontend/src/components/AuthGate.tsx)
