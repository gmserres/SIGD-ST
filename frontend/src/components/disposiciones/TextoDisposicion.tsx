import { Fragment } from 'react';

type Alineacion = 'left' | 'center' | 'right';
type Bloque =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'tabla'; columnas: string[]; alineaciones: Alineacion[]; filas: string[][] };

function celdas(linea: string) {
  const texto = linea.trim();
  if (!texto.startsWith('|') || !texto.endsWith('|')) return null;
  return texto.slice(1, -1).split(/(?<!\\)\|/).map((celda) => celda.trim().replace(/\\\|/g, '|'));
}

function obtenerBloques(texto: string): Bloque[] {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n');
  const bloques: Bloque[] = [];
  let parrafo: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ tipo: 'parrafo', texto: parrafo.join('\n') });
    parrafo = [];
  };

  for (let indice = 0; indice < lineas.length;) {
    const linea = lineas[indice];
    const columnas = celdas(linea);
    const separadores = columnas ? celdas(lineas[indice + 1] ?? '') : null;
    if (columnas && separadores?.length === columnas.length && separadores.every((marca) => /^:?-{3,}:?$/.test(marca))) {
      cerrarParrafo();
      const alineaciones = separadores.map((marca): Alineacion =>
        marca.endsWith(':') ? (marca.startsWith(':') ? 'center' : 'right') : 'left');
      const filas: string[][] = [];
      indice += 2;
      while (indice < lineas.length) {
        const fila = celdas(lineas[indice]);
        if (fila?.length !== columnas.length) break;
        filas.push(fila);
        indice += 1;
      }
      bloques.push({ tipo: 'tabla', columnas, alineaciones, filas });
    } else {
      if (linea.trim()) parrafo.push(linea);
      else cerrarParrafo();
      indice += 1;
    }
  }
  cerrarParrafo();
  return bloques;
}

function enfasis(texto: string) {
  return texto.split(/(?<!\\)(\*\*[^\n]+?\*\*|__[^\n]+?__)/g).map((parte, indice) =>
    indice % 2 === 1 ? <strong key={indice}>{parte.slice(2, -2)}</strong> : <Fragment key={indice}>{parte}</Fragment>);
}

// Los elementos reconocidos se construyen con JSX. El resto siempre se entrega como texto.
export function TextoDisposicion({ texto }: { texto: string }) {
  return <div className="d-texto-documento">{obtenerBloques(texto).map((bloque, indice) =>
    bloque.tipo === 'parrafo' ? <p key={indice}>{enfasis(bloque.texto)}</p> :
      <div className="d-tabla-texto" key={indice} tabIndex={0} role="region"
        aria-label={bloque.columnas.some(Boolean) ? bloque.columnas.join(', ') : 'Detalle económico'}>
        <table>
          {bloque.columnas.some(Boolean) && <thead><tr>{bloque.columnas.map((titulo, columna) =>
            <th key={columna} scope="col" style={{ textAlign: bloque.alineaciones[columna] }}>{enfasis(titulo)}</th>)}</tr></thead>}
          <tbody>{bloque.filas.map((fila, numero) => <tr key={numero}>{fila.map((celda, columna) =>
            <td key={columna} style={{ textAlign: bloque.alineaciones[columna] }}>{enfasis(celda)}</td>)}</tr>)}</tbody>
        </table>
      </div>)}</div>;
}
