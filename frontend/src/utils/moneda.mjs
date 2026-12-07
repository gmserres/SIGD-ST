const ARS_ENTERO = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

function decimalAcentavos(texto) {
  const limpio = texto.trim().replace(/[\s\u00a0\u202f$]/g, '');
  if (!limpio || !/^[+-]?\d[\d.,]*$/.test(limpio)) return null;

  const signo = limpio.startsWith('-') ? -1n : 1n;
  const unsigned = limpio.replace(/^[+-]/, '');
  const tieneComa = unsigned.includes(',');
  const tienePunto = unsigned.includes('.');
  let decimal = null;
  let miles = null;

  if (tieneComa && tienePunto) {
    decimal = unsigned.lastIndexOf(',') > unsigned.lastIndexOf('.') ? ',' : '.';
    miles = decimal === ',' ? '.' : ',';
  } else if (tieneComa || tienePunto) {
    const sep = tieneComa ? ',' : '.';
    const grupos = unsigned.split(sep);
    if (grupos.length > 1 && grupos.slice(1).every((grupo) => grupo.length === 3)) {
      if (grupos[0].length < 1 || grupos[0].length > 3) return null;
      miles = sep;
    } else if (grupos.length === 2 && grupos[1].length >= 1 && grupos[1].length <= 2) {
      decimal = sep;
    } else {
      return null;
    }
  }

  let entero;
  let fraccion = '';
  if (decimal) {
    const partes = unsigned.split(decimal);
    if (partes.length !== 2 || !/^\d+$/.test(partes[1]) || partes[1].length > 2) return null;
    const [parteEntera, parteDecimal] = partes;
    if (miles) {
      const grupos = parteEntera.split(miles);
      if (grupos[0].length < 1 || grupos[0].length > 3 || !/^\d+$/.test(grupos[0])
        || grupos.slice(1).some((grupo) => grupo.length !== 3 || !/^\d{3}$/.test(grupo))) return null;
      entero = grupos.join('');
    } else {
      if (!/^\d+$/.test(parteEntera)) return null;
      entero = parteEntera;
    }
    fraccion = parteDecimal.padEnd(2, '0');
  } else if (miles) {
    const grupos = unsigned.split(miles);
    if (grupos[0].length < 1 || grupos[0].length > 3 || !/^\d+$/.test(grupos[0])
      || grupos.slice(1).some((grupo) => grupo.length !== 3 || !/^\d{3}$/.test(grupo))) return null;
    entero = grupos.join('');
  } else {
    if (!/^\d+$/.test(unsigned)) return null;
    entero = unsigned;
  }

  return signo * (BigInt(entero) * 100n + BigInt(fraccion || '0'));
}

export function importeACentavos(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  return decimalAcentavos(String(valor));
}

export function sumarImportesCentavos(valores) {
  if (!Array.isArray(valores) || valores.length === 0) return null;
  let total = 0n;
  for (const valor of valores) {
    const centavos = importeACentavos(valor);
    if (centavos === null) return null;
    total += centavos;
  }
  return total;
}

export function formatearCentavosARS(centavos) {
  if (centavos === null || centavos === undefined) return '-';
  const negativo = centavos < 0n;
  const absoluto = negativo ? -centavos : centavos;
  const entero = absoluto / 100n;
  const fraccion = String(absoluto % 100n).padStart(2, '0');
  return `${negativo ? '-' : ''}$ ${ARS_ENTERO.format(entero)},${fraccion}`;
}

export function formatearMonedaARS(valor) {
  const centavos = importeACentavos(valor);
  return centavos === null ? '-' : formatearCentavosARS(centavos);
}
