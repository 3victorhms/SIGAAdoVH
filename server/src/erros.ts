import type { RespostaErro } from 'compartilhado';

/** Erro que vira uma resposta HTTP com mensagem em português para a interface. */
export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: RespostaErro['codigo'],
    mensagem: string
  ) {
    super(mensagem);
  }

  get corpo(): RespostaErro {
    return { codigo: this.codigo, mensagem: this.message };
  }
}

export const erros = {
  credenciais: () => new ErroApi(401, 'credenciais', 'Usuário ou senha incorretos.'),
  naoAutenticado: () => new ErroApi(401, 'nao_autenticado', 'Entre com seu usuário do SIGAA.'),
  /** O navegador tem o cookie, mas a sessão já não existe (tempo sem uso, ou o servidor reiniciou). */
  sessaoEncerrada: (reiniciou = false) =>
    new ErroApi(
      401,
      'sessao_expirada',
      reiniciou
        ? 'O app reiniciou há pouco (por uma atualização ou depois de um tempo parado) e, com isso, saiu da conta. Entre de novo para continuar de onde parou.'
        : 'Você ficou um tempo sem usar e, por segurança, saiu da conta. Entre de novo para continuar de onde parou.'
    ),
  sessaoExpirada: () => new ErroApi(401, 'sessao_expirada', 'Sua sessão no SIGAA expirou. Entre de novo para continuar.'),
  sigaaIndisponivel: () => new ErroApi(502, 'sigaa_indisponivel', 'O SIGAA não respondeu. Tente de novo em alguns minutos.'),
  invalido: (mensagem: string) => new ErroApi(400, 'invalido', mensagem),
  naoEncontrado: (mensagem: string) => new ErroApi(404, 'nao_encontrado', mensagem)
};

/**
 * Traduz os erros da biblioteca (mensagens "SIGAA: …") e de rede para ErroApi.
 * Erros desconhecidos continuam como estão (viram 500 e aparecem no log).
 */
export function traduzirErro(erro: unknown): unknown {
  if (erro instanceof ErroApi) return erro;
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  const codigo = (erro as { code?: string } | null)?.code;
  if (mensagem.includes('Invalid credentials')) return erros.credenciais();
  if (mensagem.includes('Session expired')) return erros.sessaoExpirada();
  if (
    codigo === 'ECONNREFUSED' ||
    codigo === 'ECONNRESET' ||
    codigo === 'ETIMEDOUT' ||
    codigo === 'ENOTFOUND' ||
    codigo === 'EAI_AGAIN' ||
    mensagem.includes('tempo esgotado')
  ) {
    return erros.sigaaIndisponivel();
  }
  return erro;
}

/** Texto curto para uma seção que falhou, sem detalhes internos. */
export function mensagemDeSecao(erro: unknown): string {
  const traduzido = traduzirErro(erro);
  if (traduzido instanceof ErroApi) return traduzido.message;
  return 'Não foi possível carregar esta parte agora.';
}
