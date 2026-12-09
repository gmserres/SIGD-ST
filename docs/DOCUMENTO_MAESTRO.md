# Documento Maestro SIGD-ST

## 1. Propósito

Este documento establece la referencia funcional principal del Sistema
Inteligente de Gestión Documental para la Secretaría Técnica (SIGD-ST).

Su finalidad es ordenar la documentación vigente y evitar que el código, los
documentos históricos de sprint o las decisiones técnicas implícitas sean
interpretados como reglas de negocio no aprobadas.

## 2. Propósito del sistema

SIGD-ST administra intervenciones administrativas de la Secretaría Técnica
desde su ingreso hasta su resolución y archivo, conservando la trazabilidad de
las actuaciones y decisiones adoptadas.

## 3. Modelo de dominio vigente

El modelo funcional objetivo es el definido en
`docs/MODELO_DOMINIO_v2.md`.

La entidad raíz del dominio es la **Solicitud de Intervención**.

El flujo general documentado es:

```text
Solicitud de Intervención
→ Decisión sobre la Intervención
→ Fondo Interviniente
→ Expediente
→ Documentos
→ Validación
→ Disposición
→ Archivo
```

El Expediente no es la entidad raíz del dominio. Su creación es consecuencia
de una Decisión sobre la Intervención adoptada respecto de una Solicitud de
Intervención.

La Decisión sobre la Intervención registra la autoridad decisora, la fecha, el
resultado, el fundamento, el Fondo Interviniente cuando corresponda y el
usuario registrante.

## 4. Principios funcionales

1. Toda intervención administrativa comienza con una Solicitud de
   Intervención.
2. La solicitud puede registrarse antes de conocer el Fondo Interviniente.
3. La determinación del Fondo Interviniente es una decisión administrativa
   reservada a la autoridad competente.
4. Fondo Interviniente y procedimiento de contratación son conceptos
   diferentes y deben registrarse de forma independiente.
5. El vínculo entre solicitud, decisión, fondo, expediente y
   disposición debe conservarse permanentemente.
6. El análisis previo de la Solicitud forma parte del proceso de decisión y no
   constituye una entidad administrativa autónoma. La actuación registrada es
   la Decisión sobre la Intervención.
7. Los expedientes existentes deben poder continuar administrándose durante
   la transición al nuevo modelo.
8. Las reglas funcionales no documentadas requieren definición y aprobación
   antes de implementarse.

## 5. Documentos normativos del proyecto

La documentación funcional se interpreta en el siguiente orden:

1. `docs/DOCUMENTO_MAESTRO.md`
2. `docs/MODELO_DOMINIO_v2.md`
3. `docs/MODELO_DOMINIO_v2_IMPLEMENTACION.md`
4. `docs/MODELO_DOMINIO.md`, como referencia del modelo anterior
5. Documentos de sprint y commit, como antecedentes históricos

Los documentos de sprint y commit describen la evolución del sistema, pero no
pueden introducir reglas de negocio que contradigan el Documento Maestro o el
Modelo de Dominio v2.

## 6. Estado de la implementación actual

### Hito: Versión demostrable

**Estado: ALCANZADO**

Base funcional: **SIGD-ST — Fondo Compensador v1.0.0**.

Validaciones del hito:

- D1 — Escenario Oficial de Demostración: **APROBADO**.
- D2 — Paquete Demostrativo Reproducible: **APROBADO**.
- D3 — Ensayo General Institucional: **APROBADO**.

Dictamen: **VERSIÓN DEMOSTRABLE LISTA CON OBSERVACIONES**.

Bloqueantes funcionales: **NINGUNO**.

La demostración recorre la Mesa de Control, la Solicitud de Intervención, la
decisión administrativa, la relación Solicitud → Expediente —incluido el caso
1:N—, la próxima acción, el proveedor seleccionado, la preparación
administrativa, el checklist y la validación. También demuestra la
incorporación de una OP, el estado `PENDIENTE_REVALIDACION`, la revalidación,
el control Proveedor ↔ OP, los resultados `COINCIDE`, `HABILITADO` y
`CUIT_DIFERENTE`, la regularización explícita y el tratamiento de múltiples OP.
El circuito concluye con una Disposición por OP, generación de DOCX,
formalización, cierre, archivo y timeline durable.

Fuera del repositorio existe el paquete `SIGD_ST_DEMO_V1.zip`. Contiene sólo
datos y documentos ficticios, una base PostgreSQL y un storage aislados, los
checkpoints CP2, CP4, CP5 y CP7, restauración controlada, verificación mediante
los resultados `DEMO LISTA` y `DEMO NO LISTA`, protecciones contra el uso
accidental del entorno de desarrollo, manifests SHA-256 y una guía del
presentador. El ZIP, los dumps y sus storages no forman parte del repositorio.

Las siguientes observaciones son **NO BLOQUEANTES PARA LA VERSIÓN
DEMOSTRABLE**:

- ampliar las instrucciones de arranque de la demo;
- documentar los puertos esperados, sus posibles colisiones y la configuración
  del storage demo;
- mejorar la actualización visual inmediata después de determinadas
  mutaciones;
- reducir el scroll vertical del Expediente;
- mejorar la legibilidad secundaria para proyección;
- ampliar eventualmente la guía para un presentador que no conozca SIGD-ST.

“Versión demostrable” no significa “despliegue institucional productivo”. La
V1 demostrable permite presentar y validar funcionalmente el circuito. Para
una utilización institucional productiva permanecen fuera de este hito, entre
otros aspectos, la autenticación productiva, el despliegue institucional
definitivo, una estrategia operativa de backup y restauración, los
procedimientos institucionales, el procedimiento anual definitivo de UC y las
integraciones futuras con sistemas externos. Estos límites no constituyen
defectos de la versión demostrable.

### Hito E3 — Sistema de Diseño SIGD-ST v1.0

**Estado visual: APROBADO.** La revisión autenticada cubrió los seis apartados de Expediente Inteligente. El [Sistema de Diseño SIGD-ST v1.0](SISTEMA_DISENO_SIGD_ST.md) establece los estándares de presentación y accesibilidad. El [registro de avance de FC03](CONSOLIDACION_INTERMEDIA_FC03.md) documenta el alcance y la evidencia de aceptación.

## 7. Hoja de ruta

1. **E4 — Disposiciones Word con formato institucional.** E4-A está aprobada funcional y visualmente para Fondo Compensador. E4-B se validó el 09/12/2026, incluida la integridad del Word descargado después del archivo. E4-C queda pendiente. Véase la [evidencia de E4-B](CONSOLIDACION_INTERMEDIA_FC03.md#e4-b--generación-emisión-descarga-e-integridad-documental).
2. **E5 — Persistencia durable de borradores de disposiciones.** Requisito previo a producción. Revisar el comportamiento y el mensaje del botón «Guardar borrador», y verificar la recuperación del borrador guardado tras reiniciar el backend.
3. **Seguridad, respaldo y verificaciones finales.** Validar acceso y permisos, respaldo y restauración, y completar la comprobación funcional del entorno institucional.
4. **Puesta en funcionamiento institucional de Fondo Compensador.** Habilitar el circuito una vez satisfechos los requisitos previos a producción.
5. **SI-01 — Importación desde SUNA y preservación documental.** Prioridad inmediata después de la puesta en funcionamiento de Fondo Compensador.
6. **Mesa de Control general.** También prioritaria después de Fondo Compensador.
7. **Ampliación posterior a CUFP, otros fondos y SAE.**

**N-01 — Adecuación normativa pendiente.** La incorporación del Decreto 2147/2026 queda sujeta a las instrucciones operativas de DGCyE. E4-A conserva el motor normativo vigente y los fundamentos de las disposiciones históricas.

### Decisiones de E4-A

- Generar un DOCX editable por OP a partir del borrador y de los datos del circuito vigente. Descargarlo como `DISPOSICION_FC_{numero}-{anio}.docx`. La contratación aporta el concepto y la OP aporta el importe bruto. El ejercicio de imputación se registra por separado.
- Conciliar el total de facturas, notas de débito y notas de crédito contra el bruto de la OP al emitir. El cálculo usa `Decimal` y conserva el signo de las notas de crédito ya negativas. Cualquier diferencia bloquea la emisión.
- Mostrar el TOTAL incluso con un único comprobante. Presentar retenciones y neto con los datos disponibles. Mostrar forma de pago cuando esté informada y CBU cuando supere la validación de formato y dígitos verificadores. Esa validación no acredita titularidad bancaria.
- Mantener el diseño en una plantilla de presentación libre de datos de proveedor y cuenta. La aprobación visual cubrió los modelos A, B, C y el caso mixto de comprobantes.

Registrar como mejora pendiente los mensajes de error de conexión en castellano, incluido el equivalente de «Failed to fetch».

### Alcance de SI-01

- Extraer los datos disponibles en SUNA e identificar el registro de origen mediante el ID SUNA obtenido desde la URL.
- Capturar la documentación completa en PDF. Calcular y conservar su SHA-256 para verificar la integridad del archivo, detectar duplicados y conservar versiones cuando cambie la documentación de un mismo origen.
- Vincular automáticamente la documentación importada al expediente correspondiente y mantener la relación con el ID SUNA y sus versiones.
- Evaluar una extensión de Chrome como alternativa técnica. La herramienta de captura permanece por definir.

## 8. Decisiones pendientes

Permanece pendiente definir si el Fondo Interviniente será representado como:

- catálogo institucional; o
- entidad propia del dominio.

Hasta que exista una decisión funcional y arquitectónica aprobada, ninguna de
las dos alternativas se considera definitiva.

También deberán definirse antes de su implementación los estados, transiciones,
responsabilidades y reglas adicionales que no estén expresamente establecidos
en el Modelo de Dominio v2.

## 9. Control de cambios

Toda modificación funcional deberá:

1. identificar la regla o decisión afectada;
2. actualizar primero la documentación rectora correspondiente;
3. contar con aprobación previa;
4. mantener trazabilidad con la implementación posterior.
