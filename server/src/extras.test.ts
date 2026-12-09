import { PassThrough } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { criarApp, semDadosPessoais } from './app.js';
import { lerConfig } from './config.js';
import { FonteFicticia } from './fonte/ficticia.js';
import { Sessoes } from './sessoes.js';
import { ContagemUso } from './uso.js';
import { EscritorZip, crc32 } from './zip.js';

const CABECALHO = { 'X-Requested-With': 'sigaadovh' };

function montar(extra: Partial<Parameters<typeof criarApp>[0]> = {}, env: NodeJS.ProcessEnv = {}) {
  const config = { ...lerConfig(env), ficticio: true };
  return criarApp({ config, fonte: new FonteFicticia(0), sessoes: new Sessoes(30), ...extra });
}

async function entrar(app: ReturnType<typeof montar>) {
  const r = await request(app).post('/api/sessao').set(CABECALHO).send({ usuario: 'aluno', senha: 'certa' });
  return r.headers['set-cookie']![0]!.split(';')[0]!;
}

/** Lê o índice de um .zip (nomes, tamanhos e CRC) para conferir o que o escritor gerou. */
function lerZip(zip: Buffer) {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const total = zip.readUInt16LE(fim + 10);
  let p = zip.readUInt32LE(fim + 16);
  const entradas: { nome: string; dados: Buffer; crc: number }[] = [];
  for (let i = 0; i < total; i++) {
    expect(zip.readUInt32LE(p)).toBe(0x02014b50);
    const crc = zip.readUInt32LE(p + 16);
    const tamanho = zip.readUInt32LE(p + 24);
    const n = zip.readUInt16LE(p + 28);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.subarray(p + 46, p + 46 + n).toString('utf8');
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const inicio = local + 30 + zip.readUInt16LE(local + 26);
    entradas.push({ nome, dados: zip.subarray(inicio, inicio + tamanho), crc });
    p += 46 + n;
  }
  return entradas;
}

describe('zip', () => {
  it('gera um .zip válido, com nomes em UTF-8 e sem repetir', async () => {
    const saida = new PassThrough();
    const partes: Buffer[] = [];
    saida.on('data', (b: Buffer) => partes.push(b));
    const zip = new EscritorZip(saida);
    await zip.adicionarTexto('Introdução.txt', 'olá');
    await zip.adicionarTexto('Introdução.txt', 'de novo');
    await zip.adicionarTexto('../fora.txt', 'x');
    await zip.finalizar();
    const entradas = lerZip(Buffer.concat(partes));
    expect(entradas.map((e) => e.nome)).toEqual(['Introdução.txt', 'Introdução (2).txt', '_fora.txt']);
    expect(entradas[0]!.dados.toString()).toBe('olá');
    for (const e of entradas) expect(e.crc).toBe(crc32(e.dados));
  });

  it('o CRC próprio bate com o conhecido', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
  });
});

describe('agenda', () => {
  it('monta o .ics e entrega por um link que não precisa do cookie', async () => {
    const app = montar();
    const c = await entrar(app);
    const r = await request(app)
      .post('/api/agenda')
      .set(CABECALHO)
      .set('Cookie', c)
      .send({
        aulas: true,
        datas: true,
        atividades: true,
        lembrete: 10,
        abrir: 'ios',
        ajustes: { '7DSIS.008|2026': { faixas: [{ dia: 3, codigos: ['M1', 'M2'] }] } }
      });
    expect(r.status).toBe(201);
    expect(r.body.url).toMatch(/^\/api\/baixar\/[\w-]{20,}$/);
    const arquivo = await request(app).get(r.body.url);
    expect(arquivo.status).toBe(200);
    expect(arquivo.headers['content-type']).toBe('text/calendar; charset=utf-8');
    expect(arquivo.headers['content-disposition']).toMatch(/^inline;/);
    expect(arquivo.text).toMatch(/^BEGIN:VCALENDAR\r\n/);
  });

  it('recusa ajustes inválidos e pedido sem nada marcado', async () => {
    const app = montar();
    const c = await entrar(app);
    const ruim = await request(app)
      .post('/api/agenda')
      .set(CABECALHO)
      .set('Cookie', c)
      .send({ aulas: true, ajustes: { 'X|2026': { faixas: [{ dia: 1, codigos: ['M1'] }] } } });
    expect(ruim.status).toBe(400);
    const vazio = await request(app).post('/api/agenda').set(CABECALHO).set('Cookie', c).send({});
    expect(vazio.status).toBe(400);
    expect((await request(app).post('/api/agenda').set('Cookie', c).send({ aulas: true })).status).toBe(400); // sem o cabeçalho
  });
});

describe('materiais', () => {
  it('baixa vários arquivos num .zip, uma vez só', async () => {
    const app = montar();
    const c = await entrar(app);
    const r = await request(app)
      .post('/api/turmas/304/arquivos')
      .set(CABECALHO)
      .set('Cookie', c)
      .send({ ids: ['f1', 'f2', 'sumiu'] });
    expect(r.status).toBe(201);
    const zip = await request(app)
      .get(r.body.url)
      .buffer(true)
      .parse((res, pronto) => {
        const partes: Buffer[] = [];
        res.on('data', (b: Buffer) => partes.push(b));
        res.on('end', () => pronto(null, Buffer.concat(partes)));
      });
    expect(zip.status).toBe(200);
    expect(zip.headers['content-type']).toBe('application/zip');
    expect(zip.headers['content-disposition']).toContain("filename*=UTF-8''Desenvolvimento");
    const nomes = lerZip(zip.body as Buffer).map((e) => e.nome);
    expect(nomes).toEqual(['Introdução ao Spring Boot.pdf', 'Slides — Relacionamentos.pdf', 'LEIA-ME - arquivos que faltaram.txt']);
    expect((await request(app).get(r.body.url)).status).toBe(410);
  });

  it('um arquivo só vai como está, para baixar', async () => {
    const app = montar();
    const c = await entrar(app);
    const r = await request(app)
      .post('/api/turmas/304/arquivos')
      .set(CABECALHO)
      .set('Cookie', c)
      .send({ ids: ['f2'] });
    const arquivo = await request(app).get(r.body.url);
    expect(arquivo.headers['content-type']).toBe('application/pdf');
    expect(arquivo.headers['content-disposition']).toMatch(/^attachment;/);
    expect(arquivo.headers['content-security-policy']).toContain('sandbox');
  });

  it('confere a lista de arquivos e a turma', async () => {
    const app = montar();
    const c = await entrar(app);
    expect((await request(app).post('/api/turmas/304/arquivos').set(CABECALHO).set('Cookie', c).send({ ids: [] })).status).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/turmas/304/arquivos')
          .set(CABECALHO)
          .set('Cookie', c)
          .send({ ids: ['../x'] })
      ).status
    ).toBe(400);
    expect(
      (
        await request(app)
          .post('/api/turmas/999/arquivos')
          .set(CABECALHO)
          .set('Cookie', c)
          .send({ ids: ['f1'] })
      ).status
    ).toBe(404);
  });
});

describe('relatar problema', () => {
  it('envia pelo GitHub quando dá, sem dados pessoais', async () => {
    const enviar = vi.fn(async () => true);
    const app = montar({ enviarRelato: enviar });
    const r = await request(app)
      .post('/api/relato')
      .set(CABECALHO)
      .send({
        tipo: 'horario',
        texto: 'Física aparece na terça. Minha matrícula é 20232003716, email a@b.com',
        tela: '/horario',
        versao: '2026-12-09',
        plataforma: 'Android · Chrome'
      });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ enviado: true, link: null });
    const [titulo, corpo] = enviar.mock.calls[0] as unknown as [string, string];
    expect(titulo).toMatch(/^\[Horário errado\] Física aparece/);
    expect(corpo).not.toContain('20232003716');
    expect(corpo).not.toContain('a@b.com');
    expect(corpo).toContain('Tela: `/horario`');
  });

  it('sem envio automático, devolve o link para abrir no GitHub', async () => {
    const app = montar({ enviarRelato: async () => false });
    const r = await request(app).post('/api/relato').set(CABECALHO).send({ tipo: 'outro', texto: 'Algo estranho aconteceu' });
    expect(r.status).toBe(200);
    expect(r.body.link).toMatch(/^https:\/\/github\.com\/3victorhms\/SIGAAdoVH\/issues\/new\?/);
    expect((await request(app).post('/api/relato').set(CABECALHO).send({ tipo: 'x', texto: 'Algo estranho' })).status).toBe(400);
  });

  it('tira números longos e e-mails, mas deixa datas e horários', () => {
    expect(semDadosPessoais('sala 47 às 13:50 em 24/11, cpf 123.456.789-00 tel (31) 99999-1234')).toBe(
      'sala 47 às 13:50 em 24/11, cpf [número removido] tel (31) [número removido]'
    );
  });
});

describe('contagem anônima', () => {
  it('soma por tela e só mostra com a chave', async () => {
    const uso = new ContagemUso(null);
    const app = montar({ uso }, { USO_CHAVE: 'segredo' });
    for (const d of ['celular', 'celular', 'computador'])
      expect((await request(app).post('/api/uso').set(CABECALHO).send({ tela: '/horario', dispositivo: d })).status).toBe(204);
    await request(app).post('/api/uso').set(CABECALHO).send({ tela: '/horario', dispositivo: 'celular', erro: true });
    await request(app).post('/api/uso').set(CABECALHO).send({ tela: 'javascript:x', dispositivo: 'celular' });
    expect((await request(app).get('/api/uso?chave=errada')).status).toBe(404);
    const r = await request(app).get('/api/uso?chave=segredo');
    expect(r.body.porTela).toEqual([{ tela: '/horario', visitas: 3, erros: 1 }]);
    expect(r.body.porDia[0]).toMatchObject({ tela: '/horario', celular: 2, computador: 1 });
  });

  it('sem chave configurada, o resumo não existe', async () => {
    expect((await request(montar()).get('/api/uso')).status).toBe(404);
  });
});
