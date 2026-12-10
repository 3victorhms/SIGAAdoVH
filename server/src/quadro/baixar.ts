import { readFile } from 'node:fs/promises';
import https from 'node:https';
import { completarCadeia } from '../fonte/certificado.js';
import { log } from '../log.js';
import { lerQuadroPdf, type PaginaQuadro } from './ler-pdf.js';

export interface OpcoesQuadro {
  /** Página do campus que lista os PDFs de horários. */
  pagina: string | null;
  /** PDFs usados se a página não puder ser lida (ou fixos, se a página for null). */
  pdfs: string[];
  /** Quanto tempo um quadro lido vale antes de procurar de novo. */
  validadeMs: number;
}

/**
 * Busca sozinho os quadros de horários do campus: lê a página de horários, acha os PDFs
 * (técnico diurno, noturno e um por curso de graduação), lê todos e junta as páginas. Guarda o
 * resultado por algumas horas e, se a busca falhar, continua usando o último quadro bom.
 */
export class FonteQuadro {
  private atual: { paginas: PaginaQuadro[]; em: number } | null = null;
  private emAndamento: Promise<PaginaQuadro[]> | null = null;
  private ultimaFalha = 0;

  constructor(private readonly opcoes: OpcoesQuadro) {}

  async obter(): Promise<PaginaQuadro[]> {
    const agora = Date.now();
    if (this.atual && agora - this.atual.em < this.opcoes.validadeMs) return this.atual.paginas;
    // Depois de uma falha, espera 10 minutos antes de tentar de novo (e usa o último bom).
    if (agora - this.ultimaFalha < 10 * 60_000) return this.atual?.paginas ?? [];
    this.emAndamento ??= this.atualizar().finally(() => (this.emAndamento = null));
    return this.emAndamento;
  }

  private async atualizar(): Promise<PaginaQuadro[]> {
    const inicio = Date.now();
    const achados = await this.acharPdfs();
    const urls = achados.length ? achados : this.opcoes.pdfs;
    const paginas: PaginaQuadro[] = [];
    for (const url of urls) {
      try {
        const quadro = await lerQuadroPdf(await baixar(url, 10 * 1024 * 1024));
        for (const p of quadro.paginas) paginas.push({ ...p, documento: url });
        log('info', 'quadro_lido', { url, paginas: quadro.paginas.length, vigencia: quadro.vigencia });
      } catch (erro) {
        log('aviso', 'quadro_pdf_falhou', { url, motivo: erro instanceof Error ? erro.message : String(erro) });
      }
    }
    if (paginas.length === 0) {
      this.ultimaFalha = Date.now();
      log('aviso', 'quadro_falhou', { pdfs: urls.length });
      return this.atual?.paginas ?? [];
    }
    this.atual = { paginas, em: Date.now() };
    log('info', 'quadro_pronto', { ms: Date.now() - inicio, pdfs: urls.length, paginas: paginas.length });
    return paginas;
  }

  /** Procura na página de horários os PDFs mais recentes de cada tipo. */
  private async acharPdfs(): Promise<string[]> {
    if (!this.opcoes.pagina) return [];
    try {
      const html = new TextDecoder().decode(await baixar(this.opcoes.pagina, 2 * 1024 * 1024));
      return escolherPdfs(html, this.opcoes.pagina);
    } catch (erro) {
      log('aviso', 'quadro_pagina_falhou', { motivo: erro instanceof Error ? erro.message : String(erro) });
      return [];
    }
  }
}

/**
 * Todos os PDFs da página, ficando só com o mais recente de cada nome
 * ("diurno.pdf" e "diurno-1.pdf" são o mesmo quadro; vale a pasta /AAAA/MM/ mais nova e, nela, o maior número).
 */
/**
 * PDFs da mesma página que não são o horário das turmas (de professores, de salas, tutoriais…):
 * nem baixa, para não gastar tempo nem confundir a leitura do quadro.
 */
const NAO_E_HORARIO_DE_TURMA = /docentes?\b|professor|\bsalas\b|\bambientes\b|tutorial|regulamento|avalia[cç]|mestrado|pro-?t[eé]cnico|edital|manual/i;

export function escolherPdfs(html: string, base: string, maximo = 12): string[] {
  const links = [...html.matchAll(/href\s*=\s*["']([^"']+\.pdf)(?:\?[^"']*)?["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1]!.replace(/&amp;/g, '&'), base).toString();
      } catch {
        return null;
      }
    })
    .filter((u): u is string => !!u);
  const chave = (u: string) => {
    const nome = decodeURIComponent(u.split('/').pop() ?? '').replace(/\.pdf$/i, '');
    const [, raiz = nome, numero = '0'] = nome.match(/^(.*?)(?:-(\d+))?$/) ?? [];
    const data =
      u
        .match(/\/(\d{4})\/(\d{2})\//)
        ?.slice(1)
        .join('') ?? '000000';
    return { raiz: raiz.toLowerCase(), ordem: `${data}${numero.padStart(4, '0')}` };
  };
  const porNome = new Map<string, { url: string; ordem: string }>();
  for (const url of links.filter((u) => !NAO_E_HORARIO_DE_TURMA.test(decodeURIComponent(u.split('/').pop() ?? '')))) {
    const { raiz, ordem } = chave(url);
    const atual = porNome.get(raiz);
    if (!atual || ordem > atual.ordem) porNome.set(raiz, { url, ordem });
  }
  return [...porNome.values()].map((v) => v.url).slice(0, maximo);
}

/** GET simples com limite de tamanho, até 3 redirecionamentos e o mesmo ajuste de certificado do SIGAA. */
export async function baixar(url: string, limite: number, tentouCadeia = false, saltos = 0): Promise<Uint8Array> {
  // Arquivo local (para desenvolver sem internet): HORARIOS_PDF=file:///caminho/horarios.pdf
  if (url.startsWith('file:')) return new Uint8Array(await readFile(new URL(url)));
  try {
    return await new Promise<Uint8Array>((resolve, reject) => {
      const req = https.get(url, { headers: { 'User-Agent': 'SIGAAdoVH (+https://github.com/3victorhms/SIGAAdoVH)' }, timeout: 20_000 }, (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (saltos >= 3) return reject(new Error('redirecionamentos demais'));
          return resolve(baixar(new URL(res.headers.location, url).toString(), limite, tentouCadeia, saltos + 1));
        }
        if (status !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${status}`));
        }
        const partes: Buffer[] = [];
        let total = 0;
        res.on('data', (parte: Buffer) => {
          total += parte.length;
          if (total > limite) req.destroy(new Error('arquivo grande demais'));
          else partes.push(parte);
        });
        res.on('end', () => resolve(new Uint8Array(Buffer.concat(partes))));
        res.on('error', reject);
      });
      req.on('timeout', () => req.destroy(new Error('tempo esgotado')));
      req.on('error', reject);
    });
  } catch (erro) {
    const codigo = (erro as { code?: string }).code ?? '';
    if (!tentouCadeia && /UNABLE_TO_VERIFY|CERT/.test(codigo)) {
      await completarCadeia(url);
      return baixar(url, limite, true, saltos);
    }
    throw erro;
  }
}
