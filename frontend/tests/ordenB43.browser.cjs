const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.B42_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const { B42_FRONTEND, B42_API, B42_CUENTA, B43_CASOS, B43_CAPTURAS } = process.env;
  for (const url of [B42_FRONTEND, B42_API]) {
    assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  }
  const casos = JSON.parse(await fs.readFile(B43_CASOS, 'utf8'));
  const cuenta = JSON.parse(await fs.readFile(B42_CUENTA, 'utf8'));
  if (B43_CAPTURAS) await fs.mkdir(B43_CAPTURAS, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.B42_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(10000);
      await page.route('**/*', (route) => {
        const { origin, pathname } = new URL(route.request().url());
        const metodo = route.request().method();
        if (![B42_FRONTEND, B42_API].includes(origin)) return route.abort();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(metodo) && pathname !== '/auth/login') return route.abort();
        return route.continue();
      });
      const navegacion = page.getByRole('navigation', { name: 'Navegación principal' });
      const capturar = async (vista) => {
        assert(await page.evaluate(() => devicePixelRatio === 1 && visualViewport.scale === 1));
        if (B43_CAPTURAS) await page.screenshot({
          path: join(B43_CAPTURAS, `${vista}-${width}x${height}.png`), animations: 'disabled',
        });
      };
      await page.goto(B42_FRONTEND);
      await page.getByLabel('Correo electrónico').fill(cuenta.email);
      await page.getByLabel('Contraseña').fill(cuenta.password);
      await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
      const mesa = page.getByRole('region', { name: 'Bandeja de trabajo' });
      const orden = mesa.locator('label').filter({ hasText: /^Orden/ }).getByRole('combobox');
      assert.equal(await orden.inputValue(), 'prioridad_recientes');
      await mesa.getByRole('searchbox').fill(casos.prefijo);
      const consulta = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().includes('/mesa-control?') && r.url().includes('buscar='));
      await mesa.getByRole('button', { name: 'Buscar', exact: true }).click();
      await consulta;
      await mesa.getByText(`${casos.mesa.length} resultados`, { exact: true }).waitFor();
      assert.deepEqual(await mesa.locator('.mesa-numero').allTextContents(), casos.mesa);
      await capturar('mesa-control');

      await mesa.locator('label').filter({ hasText: /^Tipo de trámite/ }).getByRole('combobox').selectOption('solicitud');
      const manual = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().includes('/mesa-control?') && r.url().includes('orden=recientes'));
      await orden.selectOption('recientes');
      const resultado = await (await manual).json();
      assert.deepEqual(resultado.trabajos.map((trabajo) => trabajo.numero), [...casos.solicitudes].reverse());

      await navegacion.getByRole('button', { name: 'Solicitudes de Intervención', exact: true }).click();
      const filasSolicitudes = page.locator('.solicitudes-table .solicitud-number');
      await filasSolicitudes.filter({ hasText: casos.solicitudes[0] }).waitFor();
      assert.deepEqual((await filasSolicitudes.allTextContents()).slice(0, casos.solicitudes.length), casos.solicitudes);
      await capturar('solicitudes');

      await navegacion.getByRole('button', { name: 'Expedientes', exact: true }).click();
      const filasExpedientes = page.locator('.expedientes-table-wrap tbody td:first-child');
      await filasExpedientes.filter({ hasText: casos.expedientes[0] }).waitFor();
      assert.deepEqual((await filasExpedientes.allTextContents()).slice(0, casos.expedientes.length), casos.expedientes);
      await capturar('expedientes');
      console.log(`${width} × ${height}: creación descendente, prioridad y orden manual comprobados`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
