export function nombreDeDescarga(disposicion: string | null, alternativo: string): string;
export function transferirArchivoProtegido(opciones: {
  solicitar: () => Promise<Response>;
  modo: 'vista' | 'descarga';
  nombre: string;
  tipoEsperado?: string;
  exigirNombreServidor?: boolean;
  navegador?: Window & typeof globalThis;
}): Promise<void>;
