const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.B42_PLAYWRIGHT_MODULE || 'playwright');

const referenciaDistritalAnterior = /\b(?:Órdenes? de Pago|Orden de Pago|OP)\b/i;

async function verificar() {
  const { B42_FRONTEND, B42_API, B42_CUENTA, B44_CASOS, B44_CAPTURAS } = process.env;
  for (const url of [B42_FRONTEND, B42_API]) {
    assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  }
  const casos = JSON.parse(await fs.readFile(B44_CASOS, 'utf8'));
  const cuenta = JSON.parse(await fs.readFile(B42_CUENTA, 'utf8'));
  if (B44_CAPTURAS) await fs.mkdir(B44_CAPTURAS, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.B42_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.setDefaultTimeout(10000);
      const escrituras = [];
      await page.route('**/*', (route) => {
        const { origin, pathname } = new URL(route.request().url());
        const metodo = route.request().method();
        if (![B42_FRONTEND, B42_API].includes(origin)) return route.abort();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(metodo) && pathname !== '/auth/login') {
          escrituras.push(pathname);
          return route.abort();
        }
        return route.continue();
      });
      const nav = page.getByRole('navigation', { name: 'Navegación principal' });
      const dial = page.getByRole('dialog');
      const abrir = async (numero) => {
        await nav.getByRole('button', { name: 'Expedientes', exact: true }).click();
        await page.getByRole('row').filter({ hasText: numero }).getByRole('button', { name: 'Abrir', exact: true }).click();
      };
      const capturar = async (vista) => {
        assert(await page.evaluate(() => devicePixelRatio === 1 && visualViewport.scale === 1));
        if (B44_CAPTURAS) await page.screenshot({
          path: join(B44_CAPTURAS, `${vista}-${width}x${height}.png`), animations: 'disabled',
        });
      };
      const sinNombresAnteriores = async (region) => assert.doesNotMatch(await region.innerText(), referenciaDistritalAnterior);

      await page.goto(B42_FRONTEND);
      await page.getByLabel('Correo electrónico').fill(cuenta.email);
      await page.getByLabel('Contraseña').fill(cuenta.password);
      await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
      const actividad = page.getByRole('heading', { name: 'Actividad reciente', exact: true }).locator('..');
      await actividad.getByText('Liquidación de Pago incorporada', { exact: true }).first().waitFor();
      await actividad.scrollIntoViewIfNeeded();
      await sinNombresAnteriores(actividad);
      await capturar('actividad-reciente');

      await abrir(casos.pendiente.numero);
      const principal = page.getByRole('region', { name: 'Próxima acción del expediente' });
      await principal.getByRole('button', { name: 'Controlar proveedor', exact: true }).click();
      const control = dial.getByRole('region', { name: 'Control administrativo del proveedor' });
      await control.getByText('Control pendiente', { exact: true }).waitFor();
      assert.equal(await control.getByRole('button', { name: 'Controlar proveedor', exact: true }).count(), 1);
      assert.equal(await control.getByText(/Próxima acción:/).count(), 0);
      await sinNombresAnteriores(control);
      await capturar('proveedor-pendiente');
      await dial.getByRole('button', { name: 'Cerrar', exact: true }).click();

      await abrir(casos.historico.numero);
      await page.getByRole('tab', { name: /^Documentos/ }).click();
      await page.getByRole('button', { name: new RegExp(`Ver detalle de .*${casos.historico.liquidacion}`) }).click();
      await dial.getByRole('tab', { name: 'Control económico y contractual' }).click();
      await control.getByText('La razón social detectada en la Liquidación de Pago difiere de la razón social del proveedor seleccionado.', { exact: true }).waitFor();
      await sinNombresAnteriores(control);
      await capturar('proveedor-advertencia');
      await dial.getByRole('button', { name: 'Cerrar', exact: true }).click();

      await abrir(casos.cierre.numero);
      const completitud = page.locator('.completitud-expediente');
      const cerrar = completitud.getByRole('button', { name: 'Cerrar expediente', exact: true });
      await cerrar.click();
      await completitud.getByRole('checkbox', { name: /no se esperan nuevas Liquidaciones de Pago/ }).scrollIntoViewIfNeeded();
      assert.equal(await cerrar.count(), 0);
      const confirmarCierre = completitud.getByRole('button', { name: 'Confirmar cierre', exact: true });
      const conformidad = completitud.getByRole('checkbox', { name: /no se esperan nuevas Liquidaciones de Pago/ });
      assert.equal(await confirmarCierre.count(), 1);
      assert(await confirmarCierre.isDisabled());
      await conformidad.check();
      assert(await confirmarCierre.isEnabled());
      await conformidad.uncheck();
      assert(await confirmarCierre.isDisabled());
      await sinNombresAnteriores(completitud);
      await capturar('completitud-y-cierre');
      assert.deepEqual(escrituras, []);
      console.log(`${width} × ${height}: proveedor, actividad, advertencia histórica y cierre verificados`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
