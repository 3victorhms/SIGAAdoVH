import { randomBytes } from 'node:crypto';
import type { Aluno } from 'compartilhado';
import type { ContaSigaa } from './fonte/tipos.js';
import { log } from './log.js';

/**
 * Uma pessoa logada: a conta no SIGAA fica só na memória do servidor.
 * A senha não é guardada; quando a sessão acaba, é preciso entrar de novo.
 */
export class Sessao {
  private fila: Promise<unknown> = Promise.resolve();
  private cache = new Map<string, { expira: number; valor: Promise<unknown>; em: number }>();
  ultimoUso: number;

  constructor(
    readonly id: string,
    readonly conta: ContaSigaa,
    readonly aluno: Aluno,
    private readonly relogio: () => number
  ) {
    this.ultimoUso = relogio();
  }

  /**
   * Roda uma operação no SIGAA depois das que já estão na fila.
   * O SIGAA guarda o estado da navegação (JSF), então duas operações ao mesmo tempo
   * na mesma conta podem trazer a página errada.
   */
  executar<T>(operacao: (conta: ContaSigaa) => Promise<T>): Promise<T> {
    const resultado = this.fila.then(() => operacao(this.conta));
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }

  /**
   * Guarda o resultado por `validadeMs`. Pedidos iguais que chegam juntos esperam
   * a mesma operação, em vez de repetir a consulta ao SIGAA. Erros não ficam guardados.
   */
  emCache<T>(chave: string, validadeMs: number, operacao: (conta: ContaSigaa) => Promise<T>): Promise<T> {
    const agora = this.relogio();
    const guardado = this.cache.get(chave);
    if (guardado && guardado.expira > agora) return guardado.valor as Promise<T>;
    const valor = this.executar(operacao);
    this.cache.set(chave, { expira: agora + validadeMs, valor, em: agora });
    valor.catch(() => {
      if (this.cache.get(chave)?.valor === valor) this.cache.delete(chave);
    });
    return valor;
  }

  /** Quando os dados guardados com estas chaves foram buscados no SIGAA (o mais antigo deles). */
  buscadoEm(chaves: string[]): number | null {
    const tempos = chaves.map((c) => this.cache.get(c)?.em).filter((t): t is number => t !== undefined);
    return tempos.length ? Math.min(...tempos) : null;
  }

  limparCache(): void {
    this.cache.clear();
  }

  /** Esquece o que foi guardado com chaves que começam por `prefixo` (ex.: depois de publicar no fórum). */
  esquecer(prefixo: string): void {
    for (const chave of [...this.cache.keys()]) if (chave.startsWith(prefixo)) this.cache.delete(chave);
  }

  private envios = new Map<string, number>();
  /**
   * true se o mesmo envio (ex.: a mesma resposta no mesmo tópico) já foi feito há menos de `janelaMs`.
   * Evita publicar duas vezes por um toque duplo ou uma tentativa repetida. Guarda só um resumo.
   */
  repetido(resumo: string, janelaMs: number): boolean {
    const agora = this.relogio();
    for (const [k, t] of this.envios) if (agora - t > janelaMs) this.envios.delete(k);
    if (this.envios.has(resumo)) return true;
    this.envios.set(resumo, agora);
    return false;
  }

  /** Libera um envio que falhou, para a pessoa poder tentar de novo. */
  liberar(resumo: string): void {
    this.envios.delete(resumo);
  }
}

export class Sessoes {
  private mapa = new Map<string, Sessao>();
  private varredura: NodeJS.Timeout | null = null;

  /** Quando este conjunto (e o servidor) começou: antes disso não há sessão que possa ter sobrado. */
  private readonly criadoEm: number;
  get ligadoHaMs(): number {
    return this.relogio() - this.criadoEm;
  }

  constructor(
    private readonly minutosInatividade: number,
    private readonly maximo = 500,
    private readonly relogio: () => number = Date.now
  ) {
    this.criadoEm = relogio();
  }

  get total(): number {
    return this.mapa.size;
  }

  get cheio(): boolean {
    return this.mapa.size >= this.maximo;
  }

  criar(conta: ContaSigaa, aluno: Aluno): Sessao {
    const id = randomBytes(32).toString('base64url');
    const sessao = new Sessao(id, conta, aluno, this.relogio);
    this.mapa.set(id, sessao);
    return sessao;
  }

  /** Devolve a sessão e renova o prazo, ou null se não existe ou já expirou. */
  obter(id: string | undefined): Sessao | null {
    if (!id) return null;
    const sessao = this.mapa.get(id);
    if (!sessao) return null;
    if (this.expirou(sessao)) {
      void this.encerrar(id);
      return null;
    }
    sessao.ultimoUso = this.relogio();
    return sessao;
  }

  expiraEm(sessao: Sessao): Date {
    return new Date(sessao.ultimoUso + this.minutosInatividade * 60_000);
  }

  /** Tira a sessão do mapa na hora e sai do SIGAA em seguida (sem esperar a resposta dele). */
  async encerrar(id: string): Promise<void> {
    const sessao = this.mapa.get(id);
    if (!sessao) return;
    this.mapa.delete(id);
    try {
      await sessao.executar((conta) => conta.sair());
    } catch {
      log('aviso', 'sair_falhou');
    }
  }

  varrer(): number {
    let encerradas = 0;
    for (const [id, sessao] of this.mapa) {
      if (this.expirou(sessao)) {
        void this.encerrar(id);
        encerradas++;
      }
    }
    if (encerradas) log('info', 'sessoes_expiradas', { encerradas, ativas: this.mapa.size });
    return encerradas;
  }

  iniciarVarredura(intervaloMs = 60_000): void {
    this.varredura = setInterval(() => this.varrer(), intervaloMs);
    this.varredura.unref();
  }

  async encerrarTodas(): Promise<void> {
    if (this.varredura) clearInterval(this.varredura);
    await Promise.all([...this.mapa.keys()].map((id) => this.encerrar(id)));
  }

  private expirou(sessao: Sessao): boolean {
    return this.relogio() - sessao.ultimoUso > this.minutosInatividade * 60_000;
  }
}
