import type { RespostaErro } from 'compartilhado';

export class ErroDaApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: RespostaErro['codigo'],
    mensagem: string
  ) {
    super(mensagem);
  }
}

/** Avisado quando o servidor diz que a sessão acabou (a interface volta para o login). */
let aoPerderSessao: (motivo: 'sessao_expirada' | 'nao_autenticado') => void = () => {};
export function quandoPerderSessao(f: typeof aoPerderSessao) {
  aoPerderSessao = f;
}

export async function api<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  return (await apiComData<T>(caminho, opcoes)).corpo;
}

type Opcoes = { metodo?: 'GET' | 'POST' | 'DELETE'; corpo?: unknown; sinal?: AbortSignal };

/** Como `api`, devolvendo também de quando são os dados (cabeçalho X-Dados-De do servidor). */
export async function apiComData<T>(caminho: string, opcoes: Opcoes = {}): Promise<{ corpo: T; dadosDe: number | null }> {
  let resposta: Response;
  try {
    resposta = await fetch('/api' + caminho, {
      method: opcoes.metodo ?? 'GET',
      credentials: 'same-origin',
      signal: opcoes.sinal,
      headers: {
        'X-Requested-With': 'sigaadovh',
        ...(opcoes.corpo !== undefined ? { 'Content-Type': 'application/json' } : {})
      },
      body: opcoes.corpo !== undefined ? JSON.stringify(opcoes.corpo) : undefined
    });
  } catch (erro) {
    if ((erro as Error).name === 'AbortError') throw erro;
    throw new ErroDaApi(0, 'sigaa_indisponivel', 'Sem conexão. Verifique sua internet.');
  }

  if (resposta.status === 204) return { corpo: undefined as T, dadosDe: null };
  const corpo = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    const e = (corpo ?? {}) as Partial<RespostaErro>;
    const erro = new ErroDaApi(resposta.status, e.codigo ?? 'interno', e.mensagem ?? 'Algo deu errado. Tente de novo.');
    if (resposta.status === 401 && (erro.codigo === 'sessao_expirada' || erro.codigo === 'nao_autenticado') && caminho !== '/sessao') {
      aoPerderSessao(erro.codigo);
    }
    throw erro;
  }
  const dadosDe = Date.parse(resposta.headers.get('X-Dados-De') ?? '');
  return { corpo: corpo as T, dadosDe: Number.isNaN(dadosDe) ? null : dadosDe };
}
