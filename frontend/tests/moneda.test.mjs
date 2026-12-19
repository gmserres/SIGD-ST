import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatearCentavosARS,
  formatearMonedaARS,
  importeACentavos,
  sumarImportesCentavos,
} from '../src/utils/moneda.mjs';

test('lee Decimal JSON canónico sin quitar el punto decimal', () => {
  assert.equal(importeACentavos('540000.00'), 54000000n);
  assert.equal(importeACentavos('540000.0'), 54000000n);
});

test('acepta montos agrupados y decimales argentinos e internacionales', () => {
  for (const valor of ['540.000,00', '540000,00', '540,000.00', '540.000']) {
    assert.equal(importeACentavos(valor), 54000000n, valor);
  }
});

test('suma las facturas en centavos y evita concatenar cadenas Decimal de la API', () => {
  const total = sumarImportesCentavos(['540000.00', '360000.00']);
  assert.equal(total, 90000000n);
  assert.equal(formatearCentavosARS(total), '$ 900.000,00');
});

test('formatea valores canónicos serializados por Pydantic sin multiplicar por diez', () => {
  assert.equal(formatearMonedaARS('900000.00'), '$ 900.000,00');
  assert.equal(formatearMonedaARS('18000.00'), '$ 18.000,00');
});

test('una factura no numérica invalida la suma en vez de omitirse', () => {
  assert.equal(sumarImportesCentavos(['540000.00', 'sin importe']), null);
});
