const assert = require('node:assert/strict');
const { chromium } = require(process.env.PRE01_PLAYWRIGHT_MODULE || 'playwright');

async function verificar() {
  const base = process.env.PRE01_FRONTEND_URL || 'http://127.0.0.1:5176';
  const navegador = await chromium.launch({ executablePath: process.env.PRE01_BROWSER_PATH });
  try {
    const page = await navegador.newPage({ viewport: { width: Number(process.env.PRE01_WIDTH || 1366), height: Number(process.env.PRE01_HEIGHT || 768) }, deviceScaleFactor: 1 });
    page.setDefaultTimeout(10000);
    const fila = { id: 'b1-fixture', activo: true, clave_provincial: 'PRE-B1-005', nombre_completo: 'Escuela sintética',
      nombre_abreviado: 'EP N° 5', tipo: 'EP', numero: '5' };
    const usuario = { nombre: 'Prueba B1', rol: 'ADMINISTRADOR' };
    let importaciones = 0;
    let altaManual;
    await page.route('**/src/api/config.ts', (r) => r.fulfill({
      contentType: 'text/javascript', body: 'export const API_URL = ""',
    }));
    await page.route(/^https?:\/\/[^/]+\/(auth|catalogos|mesa-control|solicitudes|expedientes|decisiones|proveedores)(\/|\?|$)/, (ruta) => {
      const req = ruta.request();
      const path = new URL(req.url()).pathname;
      if (path === '/auth/login') return ruta.fulfill({ json: { access_token: 'prueba', usuario } });
      if (path === '/auth/me') return ruta.fulfill({ json: usuario });
      if (path === '/mesa-control') return ruta.fulfill({ json: {
        indicadores: { solicitudes: 0, activos: 0, validacion: 0, disposiciones: 0 },
        trabajos: [], alertas: [], actividad: [], acciones: {}, fondos: [], prioridades: [], total: 0, por_pagina: 8,
      } });
      if (path === '/catalogos/establecimientos' || path.endsWith('/establecimientos/administracion')) {
        return ruta.fulfill({ json: [fila, { ...fila, id: 'inactivo', activo: false, clave_provincial: 'PRE-B1-099', nombre_abreviado: 'EP N° 99' }] });
      }
      if (path === '/solicitudes' && req.method() === 'POST') {
        altaManual = req.postDataJSON();
        return ruta.fulfill({ status: 201, json: { ...altaManual, id_solicitud: 'b12-fixture', estado: 'REGISTRADA' } });
      }
      if (path.endsWith('/establecimientos/importacion')) {
        importaciones++;
        assert.match(req.headers()['content-type'], /^multipart\/form-data; boundary=/);
        if (importaciones === 2) assert.match(req.postData(), /name="confirmacion"[\s\S]*huella-fixture/);
        return ruta.fulfill({ json: { validas: 1, guardadas: importaciones === 2 ? 1 : 0, errores: [], huella: 'huella-fixture' } });
      }
      return ruta.fulfill({ json: [] });
    });
    await page.goto(base);
    await page.getByLabel('Correo electrónico').fill('prueba@example.invalid');
    await page.getByLabel('Contraseña').fill('prueba');
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
    await page.getByRole('button', { name: 'Administración', exact: true }).click();
    await page.getByRole('button', { name: /^Catálogos administrativos/ }).click();
    const admin = page.getByRole('region', { name: 'Administración de establecimientos' });
    await admin.getByText('PRE-B1-005', { exact: true }).waitFor();
    await admin.getByRole('button', {name:'Nuevo establecimiento'}).click();
    const formulario = page.getByRole('dialog', {name:'Nuevo establecimiento'});
    await formulario.getByLabel('Tipo', {exact:true}).selectOption('Escuela Primaria');
    await formulario.getByLabel('Número', {exact:true}).fill('5');
    assert.equal(await formulario.getByLabel('Identificación abreviada').inputValue(), 'EP N° 5');
    assert(await formulario.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await formulario.getByRole('button', {name:'Cancelar'}).click();
    const buscar = admin.getByLabel('Buscar por código, nombre o tipo');
    await buscar.fill('NO-COINCIDE');
    await admin.getByText('Sin establecimientos para esta búsqueda.').waitFor();
    await buscar.fill('005');
    await admin.getByText('EP N° 5', { exact: true }).waitFor();
    await admin.getByRole('button', { name: 'Importar desde CSV' }).click();
    await admin.getByLabel('Archivo CSV UTF-8').setInputFiles({
      name: 'prueba.csv', mimeType: 'text/csv', buffer: Buffer.from('clave_provincial,nombre_completo,nombre_abreviado,tipo\nPRE-B1-006,Prueba,EP N° 6,EP'),
    });
    await admin.getByRole('button', { name: 'Validar archivo' }).click();
    const confirmar = admin.getByRole('button', { name: 'Confirmar carga de 1 establecimientos' });
    await confirmar.waitFor();
    assert.equal(importaciones, 1);
    await confirmar.click();
    await admin.getByText('Se incorporaron 1 establecimientos.').waitFor();
    assert.equal(importaciones, 2);
    await page.getByRole('button', { name: 'Solicitudes de Intervención', exact: true }).click();
    await page.getByRole('button', { name: '+ Nueva Solicitud', exact: true }).click();
    await page.locator('select').filter({ has: page.getByRole('option', { name: 'SUNA', exact: true, includeHidden: true }) }).selectOption('SUNA');
    const filtro = page.getByLabel('Buscar en el catálogo');
    await filtro.fill('pre-b1-005');
    const selector = page.getByLabel('Establecimiento', { exact: true });
    await selector.selectOption('b1-fixture');
    assert.equal(await selector.inputValue(), 'b1-fixture');
    await page.locator('select').filter({ has: page.getByRole('option', { name: 'MESA DE ENTRADA', exact: true, includeHidden: true }) }).selectOption('MESA DE ENTRADA');
    await filtro.fill('');
    assert.equal(await selector.locator('option[value="inactivo"]').count(), 0);
    await selector.selectOption('b1-fixture');
    await page.getByLabel('Solicitante', { exact: true }).fill('Solicitante ficticio');
    await page.getByLabel('Motivo', { exact: true }).fill('Prueba');
    await page.getByLabel('Prioridad', { exact: true }).fill('Normal');
    const registrada = page.waitForResponse((response) => response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/solicitudes');
    await page.getByRole('button', { name: 'Registrar solicitud' }).click();
    assert.equal((await registrada).status(), 201);
    assert.equal(altaManual.establecimiento_id, fila.id);
    assert.equal(altaManual.establecimiento, fila.nombre_abreviado);
    console.log('Administración, búsqueda SUNA, alta manual por ID y exclusión de inactivos verificadas en Chrome.');
  } finally {
    await navegador.close();
  }
}

verificar().catch((error) => { console.error(error); process.exitCode = 1; });
