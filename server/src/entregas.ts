import { randomBytes } from 'node:crypto';

/**
 * Links de download de uso rápido (5 minutos). A interface pede o arquivo com a sessão e recebe
 * um endereço que funciona sem o cookie: assim o arquivo abre também no Safari aberto pelo app
 * instalado no iPhone (que não enxerga os cookies do app) e no app de agenda.
 */
export type Entrega =
  | { tipo: 'pronto'; nome: string; mime: string; abrirNoNavegador: boolean; corpo: Buffer }
  | { tipo: 'arquivos'; sessaoId: string; turmaId: string; turmaNome: string; ids: string[] };

const VALIDADE_MS = 5 * 60_000;
const MAXIMO = 500;
/** Um arquivo pronto pode ser pedido de novo algumas vezes (o iPhone às vezes pede duas). */
const USOS_PRONTO = 3;

export class Entregas {
  private itens = new Map<string, { entrega: Entrega; expira: number; usos: number }>();

  constructor(private readonly relogio: () => number = Date.now) {}

  criar(entrega: Entrega): string {
    this.varrer();
    if (this.itens.size >= MAXIMO) {
      const maisAntigo = this.itens.keys().next().value;
      if (maisAntigo) this.itens.delete(maisAntigo);
    }
    const token = randomBytes(24).toString('base64url');
    this.itens.set(token, { entrega, expira: this.relogio() + VALIDADE_MS, usos: 0 });
    return token;
  }

  /** Devolve a entrega e conta o uso. Downloads de arquivos do SIGAA valem uma vez só. */
  usar(token: string): Entrega | null {
    const item = this.itens.get(token);
    if (!item || item.expira < this.relogio()) {
      this.itens.delete(token);
      return null;
    }
    item.usos++;
    if (item.entrega.tipo === 'arquivos' || item.usos >= USOS_PRONTO) this.itens.delete(token);
    return item.entrega;
  }

  private varrer() {
    const agora = this.relogio();
    for (const [token, item] of this.itens) if (item.expira < agora) this.itens.delete(token);
  }
}
