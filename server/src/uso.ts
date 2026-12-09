import { log } from './log.js';

/**
 * Contagem anônima de uso: quantas vezes cada tela abriu por dia, quantas deram erro e se foi
 * no celular ou no computador. Nada que identifique a pessoa (sem matrícula, IP, cookie ou horário exato).
 *
 * Fica na memória e, se houver DATABASE_URL (Postgres), é somada no banco a cada poucos minutos:
 * no plano grátis do Render o servidor dorme e perde a memória.
 */

export type Dispositivo = 'celular' | 'computador';
export interface LinhaUso {
  dia: string;
  tela: string;
  visitas: number;
  erros: number;
  celular: number;
  computador: number;
}

const SALVAR_A_CADA_MS = 3 * 60_000;
const DIAS_NA_MEMORIA = 60;

export class ContagemUso {
  /** Somado desde o último envio ao banco (ou tudo, sem banco). */
  private pendente = new Map<string, LinhaUso>();
  /** Sem banco: histórico na memória. */
  private memoria = new Map<string, LinhaUso>();
  private banco: { query(sql: string, valores?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>; end(): Promise<void> } | null = null;
  private pronto: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    urlBanco: string | null,
    private readonly relogio: () => Date = () => new Date()
  ) {
    if (urlBanco) this.pronto = this.conectar(urlBanco);
  }

  registrar(tela: string, dispositivo: Dispositivo, erro: boolean) {
    const dia = new Date(this.relogio().getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
    for (const mapa of this.banco ? [this.pendente] : [this.pendente, this.memoria]) {
      const chave = `${dia}|${tela}`;
      const linha = mapa.get(chave) ?? { dia, tela, visitas: 0, erros: 0, celular: 0, computador: 0 };
      if (erro) linha.erros++;
      else {
        linha.visitas++;
        linha[dispositivo]++;
      }
      mapa.set(chave, linha);
    }
    if (!this.banco) {
      this.pendente.clear();
      this.esquecerAntigos();
    }
  }

  /** Últimos dias, do mais recente ao mais antigo. */
  async resumo(dias = 30): Promise<LinhaUso[]> {
    await this.pronto;
    await this.salvar();
    if (this.banco) {
      const r = await this.banco.query(
        `SELECT to_char(dia, 'YYYY-MM-DD') AS dia, tela, visitas, erros, celular, computador
           FROM uso WHERE dia >= CURRENT_DATE - $1::int ORDER BY dia DESC, visitas DESC`,
        [dias]
      );
      return r.rows.map((l) => ({
        dia: String(l.dia),
        tela: String(l.tela),
        visitas: Number(l.visitas),
        erros: Number(l.erros),
        celular: Number(l.celular),
        computador: Number(l.computador)
      }));
    }
    const limite = new Date(this.relogio().getTime() - dias * 86_400_000).toISOString().slice(0, 10);
    return [...this.memoria.values()].filter((l) => l.dia >= limite).sort((a, b) => b.dia.localeCompare(a.dia) || b.visitas - a.visitas);
  }

  /** Envia ao banco o que foi somado (chamado de tempos em tempos e ao desligar). */
  async salvar(): Promise<void> {
    if (!this.banco || this.pendente.size === 0) return;
    const linhas = [...this.pendente.values()];
    this.pendente.clear();
    try {
      for (const l of linhas) {
        await this.banco.query(
          `INSERT INTO uso (dia, tela, visitas, erros, celular, computador) VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (dia, tela) DO UPDATE SET visitas = uso.visitas + EXCLUDED.visitas, erros = uso.erros + EXCLUDED.erros,
             celular = uso.celular + EXCLUDED.celular, computador = uso.computador + EXCLUDED.computador`,
          [l.dia, l.tela, l.visitas, l.erros, l.celular, l.computador]
        );
      }
    } catch (erro) {
      log('aviso', 'uso_nao_salvo', { mensagem: erro instanceof Error ? erro.message.slice(0, 200) : 'desconhecido' });
    }
  }

  async encerrar(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.salvar();
    await this.banco?.end().catch(() => undefined);
  }

  private async conectar(url: string) {
    try {
      const { Pool } = (await import('pg')).default;
      const pool = new Pool({ connectionString: url, max: 2, idleTimeoutMillis: 30_000 });
      await pool.query(`CREATE TABLE IF NOT EXISTS uso (
        dia date NOT NULL, tela text NOT NULL,
        visitas integer NOT NULL DEFAULT 0, erros integer NOT NULL DEFAULT 0,
        celular integer NOT NULL DEFAULT 0, computador integer NOT NULL DEFAULT 0,
        PRIMARY KEY (dia, tela))`);
      this.banco = pool;
      this.timer = setInterval(() => void this.salvar(), SALVAR_A_CADA_MS);
      this.timer.unref();
      log('info', 'uso_banco', { conectado: true });
    } catch (erro) {
      log('aviso', 'uso_banco', { conectado: false, mensagem: erro instanceof Error ? erro.message.slice(0, 200) : 'desconhecido' });
    }
  }

  private esquecerAntigos() {
    const limite = new Date(this.relogio().getTime() - DIAS_NA_MEMORIA * 86_400_000).toISOString().slice(0, 10);
    for (const [chave, l] of this.memoria) if (l.dia < limite) this.memoria.delete(chave);
  }
}
