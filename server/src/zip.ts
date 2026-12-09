import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { Writable } from 'node:stream';
import zlib from 'node:zlib';

/**
 * Escreve um .zip aos poucos numa saída (a resposta HTTP), sem montar o arquivo inteiro na memória.
 * Os arquivos vão sem compressão ("store"): PDFs, imagens e .zip de aula já vêm comprimidos, e assim
 * o servidor gasta quase nada de CPU. Limite: 4 GB no total (sem ZIP64), bem acima do que o app permite.
 */
export class EscritorZip {
  private entradas: { nome: Buffer; crc: number; tamanho: number; deslocamento: number; hora: number; data: number }[] = [];
  private escrito = 0;
  private nomes = new Set<string>();

  constructor(private readonly saida: Writable) {}

  /** Quantos bytes já saíram (para respeitar um limite de tamanho). */
  get bytes(): number {
    return this.escrito;
  }

  async adicionarArquivo(nome: string, caminho: string, quando = new Date()): Promise<void> {
    const { size } = await stat(caminho);
    let crc = 0;
    for await (const parte of createReadStream(caminho)) crc = crc32(parte as Buffer, crc);
    await this.cabecalho(nome, crc, size, quando);
    for await (const parte of createReadStream(caminho)) await this.escrever(parte as Buffer);
  }

  async adicionarTexto(nome: string, texto: string, quando = new Date()): Promise<void> {
    const dados = Buffer.from(texto, 'utf8');
    await this.cabecalho(nome, crc32(dados, 0), dados.length, quando);
    await this.escrever(dados);
  }

  /** Escreve o índice do .zip e fecha a saída. */
  async finalizar(): Promise<void> {
    const inicio = this.escrito;
    for (const e of this.entradas) {
      const c = Buffer.alloc(46);
      c.writeUInt32LE(0x02014b50, 0);
      c.writeUInt16LE(20, 4); // feito por: versão 2.0
      c.writeUInt16LE(20, 6); // precisa de: versão 2.0
      c.writeUInt16LE(0x0800, 8); // nomes em UTF-8
      c.writeUInt16LE(0, 10); // sem compressão
      c.writeUInt16LE(e.hora, 12);
      c.writeUInt16LE(e.data, 14);
      c.writeUInt32LE(e.crc, 16);
      c.writeUInt32LE(e.tamanho, 20);
      c.writeUInt32LE(e.tamanho, 24);
      c.writeUInt16LE(e.nome.length, 28);
      c.writeUInt32LE(e.deslocamento, 42);
      await this.escrever(Buffer.concat([c, e.nome]));
    }
    const fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0);
    fim.writeUInt16LE(this.entradas.length, 8);
    fim.writeUInt16LE(this.entradas.length, 10);
    fim.writeUInt32LE(this.escrito - inicio, 12);
    fim.writeUInt32LE(inicio, 16);
    await this.escrever(fim);
    await new Promise<void>((ok) => this.saida.end(ok));
  }

  private async cabecalho(nomeOriginal: string, crc: number, tamanho: number, quando: Date) {
    const nome = Buffer.from(this.nomeUnico(nomeOriginal), 'utf8');
    const { hora, data } = horaDos(quando);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0800, 6);
    h.writeUInt16LE(0, 8);
    h.writeUInt16LE(hora, 10);
    h.writeUInt16LE(data, 12);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(tamanho, 18);
    h.writeUInt32LE(tamanho, 22);
    h.writeUInt16LE(nome.length, 26);
    this.entradas.push({ nome, crc, tamanho, deslocamento: this.escrito, hora, data });
    await this.escrever(Buffer.concat([h, nome]));
  }

  /** Nome seguro dentro do .zip, sem pastas e sem repetir ("aula.pdf", "aula (2).pdf"). */
  private nomeUnico(nome: string): string {
    const limpo =
      nome
        .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
        .replace(/^\.+/, '')
        .trim()
        .slice(0, 150) || 'arquivo';
    let candidato = limpo;
    const ponto = limpo.lastIndexOf('.');
    const [base, ext] = ponto > 0 ? [limpo.slice(0, ponto), limpo.slice(ponto)] : [limpo, ''];
    for (let n = 2; this.nomes.has(candidato.toLowerCase()); n++) candidato = `${base} (${n})${ext}`;
    this.nomes.add(candidato.toLowerCase());
    return candidato;
  }

  private escrever(dados: Buffer): Promise<void> {
    if (this.saida.destroyed) return Promise.reject(new Error('download cancelado'));
    this.escrito += dados.length;
    if (this.saida.write(dados)) return Promise.resolve();
    // Espera o navegador receber antes de mandar mais (sem acumular na memória).
    return new Promise((ok, falha) => {
      const drenou = () => {
        limpar();
        ok();
      };
      const fechou = () => {
        limpar();
        falha(new Error('download cancelado'));
      };
      const limpar = () => {
        this.saida.off('drain', drenou);
        this.saida.off('close', fechou);
      };
      this.saida.on('drain', drenou);
      this.saida.on('close', fechou);
    });
  }
}

/** Data e hora no formato do MS-DOS (o do .zip), no horário de Timóteo (UTC−3). */
function horaDos(quando: Date): { hora: number; data: number } {
  const d = new Date(quando.getTime() - 3 * 3_600_000);
  const ano = Math.max(1980, d.getUTCFullYear());
  return {
    hora: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2),
    data: ((ano - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()
  };
}

let tabela: Uint32Array | null = null;

/** CRC-32 do zip. Usa o do Node quando existe (Node ≥ 20.15). */
export function crc32(dados: Buffer, anterior = 0): number {
  const nativo = (zlib as { crc32?: (d: Buffer, v?: number) => number }).crc32;
  if (typeof nativo === 'function') return nativo(dados, anterior);
  if (!tabela) {
    tabela = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabela[i] = c >>> 0;
    }
  }
  let crc = (anterior ^ 0xffffffff) >>> 0;
  for (const b of dados) crc = (tabela[(crc ^ b) & 0xff]! ^ (crc >>> 8)) >>> 0;
  return (crc ^ 0xffffffff) >>> 0;
}
