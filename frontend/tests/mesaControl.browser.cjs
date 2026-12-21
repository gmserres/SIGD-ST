const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.MC01_PLAYWRIGHT_MODULE || 'playwright');

const base = 'http://127.0.0.1:5174';
const api = 'http://127.0.0.1:8001';
const capturaDir = process.env.MC01_CAPTURAS;

async function verificar() {
  const browser = await chromium.launch({ executablePath: process.env.MC01_BROWSER_PATH });
  try {
    if (capturaDir) await mkdir(capturaDir, { recursive: true });
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(10000);
      await page.goto(base);
      const env = process.env;
      await page.getByLabel('Correo electrónico').fill(env.MC01_EMAIL);
      await page.getByLabel('Contraseña').fill(env.MC01_PASSWORD);
      await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
      const bandeja = page.getByRole('region', { name: 'Bandeja de trabajo' });
      await bandeja.getByText(/^\d+ resultados$/).waitFor();
      const h = { Authorization: `Bearer ${await page.evaluate(() => sessionStorage.getItem('sigd_st_session_token'))}` };
      assert.equal((await page.request.get(`${api}/mesa-control`)).status(), 401);
      const principal = await page.request.get(`${api}/mesa-control`, { headers: h });
      assert.equal(principal.status(), 200, await principal.text());
      const datos = await principal.json();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      if (capturaDir) await page.screenshot({ path: join(capturaDir, `mesa-control-${width}x${height}.png`), fullPage: true });

      const indicadores = [
        ['solicitudes', 'Solicitudes pendientes de decisión'], ['activos', 'Expedientes activos'],
        ['validacion', 'Expedientes pendientes de validación'],
        ['disposiciones', 'Expedientes con disposiciones pendientes'],
      ];
      for (const [id, titulo] of indicadores) {
        const boton = page.getByRole('button', { name: new RegExp(titulo) });
        assert.match(await boton.innerText(), new RegExp(`^${datos.indicadores[id]}\\b`));
        const consulta = page.waitForResponse((res) => res.url().includes(`indicador=${id}`));
        await boton.click();
        assert.equal((await (await consulta).json()).total, datos.indicadores[id]);
        await bandeja.getByText(`${datos.indicadores[id]} resultados`, { exact: true }).waitFor();
      }

      await page.getByRole('button', { name: 'Limpiar filtros' }).click();
      await bandeja.getByText(`${datos.total} resultados`, { exact: true }).waitFor();
      const solicitud = datos.trabajos.find((t) => t.tipo === 'solicitud' && t.id_suna);
      const buscador = bandeja.getByRole('searchbox', { name: 'Buscar', exact: true });
      if (solicitud) {
        await buscador.fill(solicitud.id_suna);
        await bandeja.getByRole('button', { name: 'Buscar', exact: true }).click();
        await bandeja.getByRole('button', { name: `Abrir ${solicitud.numero}` }).click();
        await page.getByRole('heading', { name: 'Gestión de la Solicitud' }).waitFor();
        await page.getByRole('button', { name: 'Volver a Mesa de Control', exact: false }).click();
        assert.equal(await buscador.inputValue(), solicitud.id_suna);
        await bandeja.getByRole('button', { name: `Abrir ${solicitud.numero}` }).waitFor();
      }
      const activo = datos.trabajos.find((t) => t.tipo === 'expediente' && t.destino);
      if (activo) {
        await page.getByRole('button', { name: 'Limpiar filtros' }).click();
        const accion = await page.request.get(`${api}/expedientes/${activo.id}/proxima-accion`, { headers: h });
        assert.deepEqual(activo.destino, await accion.json());
        await bandeja.getByRole('button', { name: `Abrir ${activo.numero}` }).click();
        await page.getByRole('button', { name: 'Volver a Mesa de Control', exact: false }).waitFor();
        if (activo.destino.codigo === 'CONTROLAR_PROVEEDOR') {
          await page.getByRole('tab', { name: /^Documentos\b/, selected: true }).waitFor();
          if (activo.destino.documento_op_id) {
            const documento = page.getByRole('dialog');
            await documento.waitFor();
            await page.keyboard.press('Escape');
            await documento.waitFor({ state: 'hidden' });
          }
        }
        await page.getByRole('button', { name: 'Volver a Mesa de Control', exact: false }).click();
      }
      const archivado = datos.actividad.find((e) => e.tipo === 'expediente');
      if (archivado) {
        const seccion = page.getByRole('heading', { name: 'Actividad reciente' }).locator('..');
        await seccion.getByRole('button', { name: archivado.numero, exact: true }).first().click();
        await page.getByRole('tab', { name: /^Historial\b/, selected: true }).waitFor();
        await page.getByRole('button', { name: 'Volver a Mesa de Control', exact: false }).click();
      }
      const alertaProveedor = datos.alertas.find((a) => a.destino?.codigo === 'CONTROLAR_PROVEEDOR');
      assert(alertaProveedor, 'El entorno aislado debe tener una alerta de control de proveedor.');
      const alertas = page.getByRole('heading', { name: 'Alertas', exact: true }).locator('..');
      await alertas.getByRole('button', { name: alertaProveedor.numero, exact: true }).click();
      const detalle = page.getByRole('dialog', { name: /^Liquidación de Pago/ });
      await detalle.getByRole('tab', { name: 'Control económico y contractual', selected: true }).waitFor();
      const control = detalle.getByRole('region', { name: 'Control administrativo del proveedor' });
      await control.waitFor();
      await page.waitForFunction((id) => document.activeElement?.id === `control-proveedor-${id}`,
        alertaProveedor.destino.documento_op_id);
      await page.keyboard.press('Escape');
      await detalle.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Volver a Mesa de Control', exact: false }).click();

      await buscador.fill('MC01-SIN-RESULTADOS');
      await bandeja.getByRole('button', { name: 'Buscar', exact: true }).click();
      await bandeja.getByText('No hay trámites pendientes con los filtros aplicados.').waitFor();
      const nuevaConsulta = page.waitForResponse((res) => res.url().includes('/mesa-control?'));
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('sigd-st:api-mutated')));
      assert((await nuevaConsulta).ok());
      await page.route('**/mesa-control?*', (r) => r.fulfill({
        status: 503, json: {}, headers: { 'access-control-allow-origin': base },
      }));
      await page.getByRole('button', { name: 'Limpiar filtros' }).click();
      await bandeja.getByText('No se pudo consultar la Mesa de Control.').waitFor();
      await page.unroute('**/mesa-control?*');
      await bandeja.getByRole('button', { name: 'Reintentar' }).click();
      await bandeja.getByText(`${datos.total} resultados`, { exact: true }).waitFor();
      await page.close();
      console.log(`MC-01 ${width} × ${height}: indicadores, navegación, búsqueda, persistencia de filtros, refresco, vacío y error.`);
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
