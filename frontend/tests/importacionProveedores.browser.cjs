const assert = require('node:assert/strict');
const { chromium } = require(process.env.PRE01_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const navegador = await chromium.launch({ executablePath: process.env.PRE01_BROWSER_PATH });
  try {
    for (const rol of ['ADMINISTRADOR', 'SECRETARIO_TECNICO', 'OPERADOR', 'CONSULTA']) {
      const pagina = await navegador.newPage({ viewport: { width: 1366, height: 768 } });
      pagina.setDefaultTimeout(10000);
      const usuario = { nombre: 'Prueba CSV', rol };
      const proveedor = { id_proveedor: 'sintetico', cuit: '27123456780', razon_social: 'Proveedor Álamo', activo: true };
      let incorporado = false;
      let solicitudes = 0;
      await pagina.route('**/src/api/config.ts', (ruta) => ruta.fulfill({
        contentType: 'text/javascript', body: 'export const API_URL = ""',
      }));
      await pagina.route(/^https?:\/\/[^/]+\/(auth|catalogos|mesa-control|solicitudes|expedientes|decisiones|proveedores)(\/|\?|$)/, (ruta) => {
        const req = ruta.request();
        const path = new URL(req.url()).pathname;
        if (path === '/auth/login') return ruta.fulfill({ json: { access_token: 'prueba', usuario } });
        if (path === '/auth/me') return ruta.fulfill({ json: usuario });
        if (path === '/mesa-control') return ruta.fulfill({ json: {
          indicadores: { solicitudes: 0, activos: 0, validacion: 0, disposiciones: 0 },
          trabajos: [], alertas: [], actividad: [], acciones: {}, fondos: [], prioridades: [], total: 0, por_pagina: 8,
        } });
        if (path === '/proveedores/importacion') {
          solicitudes++;
          assert.match(req.headers()['content-type'], /^multipart\/form-data; boundary=/);
          incorporado = solicitudes > 1;
          if (incorporado) assert.match(req.postData(), /name="confirmacion"[\s\S]*huella-sintetica/);
          return ruta.fulfill({ json: {
            huella: 'huella-sintetica', confirmada: incorporado,
            filas: [{ fila: 2, ...proveedor, estado: incorporado ? 'incorporado' : 'nuevo' }],
            cantidades: { nuevo: incorporado ? 0 : 1, sin_diferencias: 0, razon_social_distinta: 0,
              inactivo: 0, invalido: 0, duplicado: 0, incorporado: incorporado ? 1 : 0 },
            incorporadas: incorporado ? 1 : 0, omitidas: 0, observadas: 0, errores: 0,
          } });
        }
        if (path === '/proveedores') return ruta.fulfill({ json: incorporado ? [proveedor] : [] });
        return ruta.fulfill({ json: [] });
      });
      await pagina.goto(process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5174');
      await pagina.getByLabel('Correo electrónico').fill('prueba@example.invalid');
      await pagina.getByLabel('Contraseña').fill('prueba');
      await pagina.getByRole('button', { name: 'Ingresar', exact: true }).click();
      await pagina.getByRole('button', { name: 'Administración', exact: true }).click();
      await pagina.getByRole('button', { name: /^Catálogos administrativos/ }).click();
      if (rol === 'ADMINISTRADOR') await pagina.getByRole('button', { name: 'Proveedores', exact: true }).click();
      await pagina.getByRole('heading', { name: 'Proveedores', exact: true }).waitFor();
      const importar = pagina.getByRole('button', { name: 'Importar desde CSV' });
      if (rol === 'OPERADOR' || rol === 'CONSULTA') {
        assert.equal(await importar.count(), 0);
        continue;
      }
      await importar.click();
      const modal = pagina.getByRole('dialog', { name: 'Importar proveedores desde CSV' });
      await modal.getByLabel('Archivo CSV de SICOINCE').setInputFiles({
        name: 'sicoince-sintetico.csv', mimeType: 'text/csv',
        buffer: Buffer.from('Cuit;Razon Social\n27123456780;Proveedor Álamo\n;\n'),
      });
      await modal.getByRole('button', { name: 'Revisar archivo' }).click();
      await modal.getByText('Nuevos: 1').waitFor();
      assert.equal(solicitudes, 1);
      await modal.getByRole('button', { name: 'Confirmar importación' }).click();
      await modal.getByText('Incorporados: 1. Omitidos: 0. Con observaciones: 0.').waitFor();
      await modal.getByRole('button', { name: 'Cerrar' }).click();
      await pagina.getByText('Proveedor Álamo', { exact: true }).waitFor();
      if (rol === 'ADMINISTRADOR') {
        await pagina.getByRole('button', { name: 'Expedientes', exact: true }).click();
        await pagina.getByRole('button', { name: /Nuevo expediente/i }).click();
        await pagina.getByRole('button', { name: 'Agregar contratación' }).click();
        await pagina.getByRole('option', { name: 'Proveedor Álamo', exact: true }).waitFor({ state: 'attached' });
      }
    }
    console.log('Chrome: permisos, revisión, confirmación, catálogo y selector verificados con datos sintéticos.');
  } finally {
    await navegador.close();
  }
}

verificar().catch((error) => { console.error(error); process.exitCode = 1; });
