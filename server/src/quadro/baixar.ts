import { readFile } from 'node:fs/promises';
import https from 'node:https';
import { completarCadeia } from '../fonte/certificado.js';
import { log } from '../log.js';
import { lerQuadroPdf, type Quadro } from './ler-pdf.js';

export interface OpcoesQuadro {
  /** Página do campus que lista os PDFs de horários. */
  pagina: string | null;
  /** PDF usado se a página não puder ser lida (ou fixo, se a página for null). */
  pdf: string | null;
  /** Quanto tempo um quadro lido vale antes de procurar de novo. */
  validadeMs: number;
}

/**
 * Busca o quadro de horários do campus sozinho: lê a página de horários, acha o PDF do
 * ensino técnico diurno mais recente e o lê. Guarda o resultado por algumas horas e, se a
 * busca falhar, continua usando o último quadro bom.
 */
export class FonteQuadro {
  private atual: { quadro: Quadro; url: string; em: number } | null = null;
  private emAndamento: Promise<Quadro | null> | null = null;
  private ultimaFalha = 0;

  constructor(private readonly opcoes: OpcoesQuadro) {}

  async obter(): Promise<Quadro | null> {
    const agora = Date.now();
    if (this.atual && agora - this.atual.em < this.opcoes.validadeMs) return this.atual.quadro;
    // Depois de uma falha, espera 10 minutos antes de tentar de novo (e usa o último bom).
    if (agora - this.ultimaFalha < 10 * 60_000) return this.atual?.quadro ?? null;
    this.emAndamento ??= this.atualizar().finally(() => (this.emAndamento = null));
    return this.emAndamento;
  }

  private async atualizar(): Promise<Quadro | null> {
    const inicio = Date.now();
    try {
      const url = (await this.acharPdf()) ?? this.opcoes.pdf;
      if (!url) throw new Error('nenhum PDF de horários encontrado');
      const quadro = await lerQuadroPdf(await baixar(url, 10 * 1024 * 1024));
      if (quadro.paginas.length === 0) throw new Error('o PDF não tem páginas de horário reconhecíveis');
      this.atual = { quadro, url, em: Date.now() };
      log('info', 'quadro_lido', { ms: Date.now() - inicio, paginas: quadro.paginas.length, vigencia: quadro.vigencia, url });
      return quadro;
    } catch (erro) {
      this.ultimaFalha = Date.now();
      log('aviso', 'quadro_falhou', { motivo: erro instanceof Error ? erro.message : String(erro) });
      return this.atual?.quadro ?? null;
    }
  }

  /** Procura na página de horários o PDF do diurno mais recente (pelo /AAAA/MM/ do endereço). */
  private async acharPdf(): Promise<string | null> {
    if (!this.opcoes.pagina) return null;
    try {
      const html = new TextDecoder().decode(await baixar(this.opcoes.pagina, 2 * 1024 * 1024));
      return escolherPdf(html, this.opcoes.pagina);
    } catch (erro) {
      log('aviso', 'quadro_pagina_falhou', { motivo: erro instanceof Error ? erro.message : String(erro) });
      return null;
    }
  }
}

export function escolherPdf(html: string, base: string): string | null {
  const links = [...html.matchAll(/href\s*=\s*["']([^"']+\.pdf)(?:\?[^"']*)?["']/gi)]
    .map((m) => {
      try {
        return new URL(m[1]!.replace(/&amp;/g, '&'), base).toString();
      } catch {
        return null;
      }
    })
    .filter((u): u is string => !!u && /diurno/i.test(decodeURIComponent(u)) && !/noturno|gradua|superior/i.test(decodeURIComponent(u)));
  if (links.length === 0) return null;
  const data = (u: string) =>
    u
      .match(/\/(\d{4})\/(\d{2})\//)
      ?.slice(1)
      .join('') ?? '000000';
  // Mais recente pela pasta /AAAA/MM/; empate: o que aparece primeiro na página.
  return [...links].sort((a, b) => data(b).localeCompare(data(a)))[0]!;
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
