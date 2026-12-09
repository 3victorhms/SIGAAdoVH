import type { RespostaDownload } from 'compartilhado';
import { api } from './api';

/**
 * Pede ao servidor os arquivos da turma (um arquivo vai como está; vários, num .zip) e abre o
 * link de download, que vale por 5 minutos e não depende do cookie.
 */
export async function baixarArquivos(turmaId: string, ids: string[]): Promise<string> {
  const { url } = await api<RespostaDownload>(`/turmas/${encodeURIComponent(turmaId)}/arquivos`, { metodo: 'POST', corpo: { ids } });
  window.location.assign(url);
  return url;
}
