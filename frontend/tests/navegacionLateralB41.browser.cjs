const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.B42_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const { B42_FRONTEND, B42_API, B42_CUENTA, B4_LATERAL_CAPTURAS, B4_LATERAL_ANTES } = process.env;
  for (const url of [B42_FRONTEND, B42_API]) assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname));
  const cuenta = JSON.parse(await fs.readFile(B42_CUENTA, 'utf8'));
  if (B4_LATERAL_CAPTURAS) await fs.mkdir(B4_LATERAL_CAPTURAS, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.B42_BROWSER_PATH });
  try {
    for (const [width, height] of [[1920, 1080], [1366, 768]]) {
      const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 1});
      await page.route('**/*', (route) => {
        const { origin, pathname } = new URL(route.request().url());
        if (![B42_FRONTEND, B42_API].includes(origin)) return route.abort();
        if (!['GET', 'HEAD', 'OPTIONS'].includes(route.request().method()) && pathname !== '/auth/login') return route.abort();
        return route.continue();
      });
      const nav = page.getByRole('navigation', { name: 'Navegación principal' });
      const boton = (name) => page.getByRole('button', { name, exact: true });
      const barra = page.locator('.sidebar');
      const captura = async (vista) => {
        assert(await page.evaluate(() => devicePixelRatio === 1 && visualViewport.scale === 1));
        if (B4_LATERAL_CAPTURAS) await page.screenshot({
          path: join(B4_LATERAL_CAPTURAS, `${B4_LATERAL_ANTES ? 'antes' : 'despues'}-${vista}-${width}x${height}.png`),
          animations: 'disabled',
        });
      };
      const alInicio = () => page.evaluate(() => window.scrollTo(0, 0));
      const desplazar = () => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const abrir = async (numero) => {
        await nav.getByRole('button', { name: 'Expedientes', exact: true }).click();
        await page.getByRole('row').filter({ hasText: numero }).getByRole('button', { name: 'Abrir', exact: true }).click();
      };
      const verificarBarra = async () => {
        const medida = await barra.evaluate((el) => {
          const rect = el.getBoundingClientRect();
          return { top: rect.top, right: rect.right, width: rect.width, height: rect.height, scroll: el.scrollTop,
            contenido: document.querySelector('.content').getBoundingClientRect().left,
            horizontal: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        });
        assert(Math.abs(medida.top) <= 1);
        assert.equal(medida.height, height);
        assert.equal(medida.width, 270);
        assert.equal(medida.right, medida.contenido);
        assert.equal(medida.scroll, 0);
        assert.equal(medida.horizontal, false);
        for (const elemento of ['.brand-product-logo', '.brand-institution', '.sidebar-nav']) {
          const rect = await barra.locator(elemento).boundingBox();
          assert(rect && rect.y >= 0 && rect.y + rect.height <= height);
        }
      };
      await page.goto(B42_FRONTEND);
      await page.getByLabel('Correo electrónico').fill(cuenta.email);
      await page.getByLabel('Contraseña').fill(cuenta.password);
      await boton('Ingresar').click();
      await abrir('033-PRUEBA-V04-8/2026');
      await page.getByRole('tab', { name: /^Historial/ }).click();
      await page.locator('#expediente-historial tbody tr').first().waitFor();
      await alInicio();
      await captura('expediente-inicio');
      await desplazar();
      await page.waitForFunction(() => window.scrollY > 250);
      await captura('expediente-desplazado');

      if (B4_LATERAL_ANTES) {
        assert((await barra.boundingBox()).y < -250);
        await page.close();
        continue;
      }
      await verificarBarra();

      await page.getByRole('tab', { name: /^Documentos/ }).click();
      await page.getByRole('button', { name: /Ver detalle de .*2026-990088/ }).click();
      const dialogo = page.getByRole('dialog');
      await dialogo.getByRole('tab', { name: 'Control económico y contractual' }).click();
      await dialogo.getByRole('region', { name: 'Control administrativo del proveedor' }).waitFor();
      const modal = await dialogo.boundingBox();
      assert(modal && modal.x >= 0 && modal.y >= 0 && modal.x + modal.width <= width && modal.y + modal.height <= height);
      await captura('modal');
      await dialogo.getByRole('button', { name: 'Cerrar', exact: true }).click();
      await verificarBarra();

      await nav.getByRole('button', { name: 'Expedientes', exact: true }).click();
      await page.getByRole('button', { name: /Nuevo Expediente Manual/ }).click();
      for (let i = 0; i < 24; i++) await boton('Agregar contratación').click();
      await alInicio();
      await captura('formulario-inicio');
      await desplazar();
      await page.waitForFunction(() => window.scrollY > 250);
      await verificarBarra();
      assert(await page.locator('.contract-table-wrap').evaluate((el) => el.scrollWidth <= el.clientWidth));
      await captura('formulario-desplazado');

      await page.setViewportSize({width, height: 440});
      await alInicio();
      const sobrante = await barra.evaluate((el) => el.scrollHeight - el.clientHeight);
      assert(sobrante > 0);
      await barra.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      assert(await barra.evaluate((el) => el.scrollTop > 0));
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      const administracion = await nav.getByRole('button', { name: 'Administración' }).boundingBox();
      assert(administracion && administracion.y >= 0 && administracion.y + administracion.height <= 440);
      console.log(`${width} × ${height}: barra, historial, tabla, formulario, modal y scroll independiente verificados`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
verificar().catch((error) => { console.error(error); process.exitCode = 1; });
