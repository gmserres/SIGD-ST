# PRE-01-B4 · Informe de consolidación

**Estado.** PRE-01-B4 queda cerrada técnica y funcionalmente. El operador aprobó los cuatro bloques y el ajuste residual de navegación lateral. La integración fue autorizada, condicionada a los controles previos.

| Bloque | Resultado y evidencia | Commit local |
| --- | --- | --- |
| B4.1 · Aprovechamiento del espacio | Aprobación manual del editor panorámico, análisis y proveedor en paralelo, detalle compacto y alta con contrataciones. Chrome al 100 % en 1920 × 1080 y 1366 × 768, con texto extenso, tres contratos y tres comprobantes. [Evidencia B4.1](PRE_01_B4_1_PANORAMICA.md) | `606393bb986c6e43a0d4ad4b0f200817a035d416` |
| B4.2 · Continuidad contextual | Aprobación manual de borrador, emisión, formalización, cierre, archivo y continuidad tras el control de proveedor. Verificación en Chrome de acceso contextual, filtros y confirmaciones. [Evidencia B4.2](PRE_01_B4_2_CONTINUIDAD_OPERATIVA.md) | `d5f53df929371bd6b9b078c0935da4d07293c60f` |
| B4.3 · Orden de bandejas | Aprobación manual en Expedientes, Solicitudes y Mesa de Control. Las altas recientes preceden a las anteriores dentro de la prioridad y antes de paginar, incluso con fechas administrativas invertidas. [Evidencia B4.3](PRE_01_B4_3_ORDEN_BANDEJAS.md) | `6b368ae94b385cc4a37772102da250f7599640d9` |
| B4.4 · Consistencia | Aprobación manual de control, advertencia histórica, completitud, terminología distrital y confirmación única de cierre. B4.4-V03 verificó fecha, aviso, casilla y botón deshabilitado hasta la conformidad. Las pruebas de navegador abren el formulario y verifican los controles sin ejecutar el cierre. [Evidencia B4.4](PRE_01_B4_4_CONSISTENCIA.md) | `4196bcd8eaab0bbebdea93c20604570e70a54cb4` |

## Controles de integración

- Revisión Alembic única `20261217_0036`. Se verificó mediante el ejecutor seguro en `sigdst_fc03_upgrade_test` con PostgreSQL aislado. El corte incluye la migración aprobada de B4.3. Se instaló desde cero durante B4.3 y se comprobó su revisión en la consolidación.
- **738 pruebas backend** aprobadas con integraciones PostgreSQL. **76 pruebas frontend**, typecheck y build aprobados. Las regresiones Chrome B4.1, B4.2, B4.3 y B4.4 se ejecutaron en ambas resoluciones. El build conserva los avisos previos de directivas de módulo de lucide-react.
- `codex/pre-01-b4` se basa en `894f1922978c030eb845e01ecb588c5b8a481643`. La referencia remota de main coincidió con esa base al revisarla. La consolidación comprende cinco commits de alcance PRE-01-B4. Los archivos locales de pruebas SUNA, una copia de la extensión y el contenido de output continúan excluidos.
- B4.4 permanece en su propio commit. El ajuste lateral, su regresión y este informe se consolidan con el mensaje `fix(ux): anclar navegacion lateral y cerrar PRE-01-B4`.

## Observación residual B4.1 · Navegación lateral

En las dos resoluciones de escritorio, la barra comparte el ancho aprobado y queda anclada al borde superior de la ventana. El documento sigue siendo el contenedor de desplazamiento principal para conservar la posición de retorno de Mesa de Control y del historial. La barra tiene desplazamiento vertical interno cuando su contenido supera el alto de la ventana. La disposición adaptable de navegación superior para pantallas estrechas conserva su comportamiento.

Chrome verificó el ajuste a 1920 × 1080 y 1366 × 768 al 100 %, sin desbordamiento horizontal de página en los recorridos. El ensayo de altura reducida confirmó que se llega a Administración desplazando la barra sin mover la página. Se repitieron typecheck, las 76 pruebas frontend, build y la regresión de continuidad B4.2.

La evidencia se obtuvo con el expediente sintético 033-PRUEBA-V04-8/2026, su historial y su modal de Liquidación de Pago, y con un formulario de alta con una tabla extensa sin guardar. Las capturas comparativas quedan fuera de Git. La prueba `frontend/tests/navegacionLateralB41.browser.cjs` verifica las dos dimensiones de referencia y un viewport adicional de 440 px de alto para comprobar el desplazamiento independiente. Usa `B42_FRONTEND`, `B42_API`, `B42_CUENTA` y las rutas opcionales `B42_PLAYWRIGHT_MODULE`, `B42_BROWSER_PATH` y `B4_LATERAL_CAPTURAS`.

El operador verificó el desplazamiento hasta el final del **Historial de 033-PRUEBA-V04-8/2026**. Confirmó que permanecieron visibles el logo, la identificación institucional, las opciones de navegación y la versión. El cambio se limita al CSS de escritorio.

N-01 permanece abierta y DI-001 vigente. La aprobación UX y la eventual integración a main son independientes de la autorización para uso institucional.
