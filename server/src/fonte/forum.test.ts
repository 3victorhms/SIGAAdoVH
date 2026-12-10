import { describe, expect, it } from 'vitest';
import { SigaaPageIFSC } from 'sigaa-api-cefet';
import { abrirTopicoDoForum, criarTopicoNoForum, dataHora, formatoDoForum, lerForumDoCurso, responderTopicoDoForum } from './forum.js';
import type { Navegador } from './portal.js';

// Telas inventadas no formato do SIGAA (nomes e matrículas falsos).
const pagina = (body: string, url: string) =>
  new SigaaPageIFSC({ url: new URL(url), body, headers: {}, statusCode: 200, requestOptions: { method: 'GET', headers: {} } });

const PORTAL = `<form id="formForum" name="formForum" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="formForum" value="formForum"><input type="hidden" name="javax.faces.ViewState" value="j_id9">
<a href="#" onclick="jsfcljs(document.getElementById('formForum'),{'formForum:novo':'formForum:novo'},'');return false">Cadastrar novo tópico para este fórum</a>
<a href="#" onclick="jsfcljs(document.getElementById('formForum'),{'formForum:todos':'formForum:todos'},'');return false">Visualizar todos os tópicos para este fórum</a>
<table class="listagem"><thead><tr><th>Título</th><th>Autor</th><th>Respostas</th><th>Data</th></tr></thead>
<tbody><tr class="linhaPar">
<td><a href="#" onclick="jsfcljs(document.getElementById('formForum'),{'formForum:ver':'formForum:ver','idTopico':'4812'},'');return false">Tópico secreto de exemplo</a></td>
<td><acronym title="FULANA DE TAL EXEMPLO">20209990001</acronym></td><td>3</td><td>18/11/2026 11:09:13</td>
</tr></tbody></table></form>`;

const TOPICO = `<table class="formulario"><tr class="cabecalho"><td>18/11/2026 11:09:13</td><td><b>Postado por:</b> FULANA DE TAL EXEMPLO - 20209990001</td></tr>
<tr><td><img src="/sigaa/img/no_picture.png"></td><td>Mensagem secreta de exemplo</td></tr></table>
<div class="paginacao">Página 1 / 1</div>
<form id="formResposta" name="formResposta" method="post" action="/sigaa/cv/forum/topico.jsf">
<textarea name="formResposta:texto"></textarea>
<input type="submit" name="formResposta:postar" value="Postar Mensagem"><input type="hidden" name="javax.faces.ViewState" value="j_id12">
</form>`;

const TODOS = `<form id="formLista" name="formLista" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="text" name="formLista:busca"><input type="submit" name="formLista:buscar" value="Buscar">
<table class="listagem"><tr><th>Título</th><th>Autor</th><th>Respostas</th><th>Última postagem</th><th></th></tr>
<tr><td><a href="#" onclick="jsfcljs(document.getElementById('formLista'),{'formLista:ver':'formLista:ver','idForumMensagem':'4813'},'');return false">Tópico grande de exemplo</a></td><td>FULANO GRANDE</td><td>67</td><td>17/11/2026 21:55</td><td></td></tr>
</table></form>`;

const NOVO = `<form id="formNovo" name="formNovo" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="text" name="formNovo:titulo"><textarea name="formNovo:conteudo"></textarea>
<input type="submit" name="formNovo:cadastrar" value="Cadastrar Tópico"><input type="submit" name="formNovo:voltar" value="<< Voltar"></form>`;

describe('formato do fórum (diagnóstico)', () => {
  it('mostra a estrutura sem mensagens, nomes nem matrículas', async () => {
    const pedidos: string[] = [];
    const nav: Navegador = {
      get: async (c) => {
        pedidos.push('GET ' + c);
        return pagina(PORTAL, 'https://sig.cefetmg.br' + c);
      },
      post: async (c, valores) => {
        pedidos.push('POST ' + c + ' ' + Object.keys(valores).join(','));
        if ('formForum:todos' in valores) return pagina(TODOS, 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf');
        if ('formForum:novo' in valores) return pagina(NOVO, 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf');
        return pagina(TOPICO, 'https://sig.cefetmg.br/sigaa/cv/forum/topico.jsf');
      }
    };
    const linhas = (await formatoDoForum(nav)).join('\n');

    expect(linhas).toContain('colunas: Título | Autor | Respostas | Data');
    expect(linhas).toContain('linhas de tópicos: 1');
    expect(linhas).toContain('mensagens ("Postado por"): 1');
    expect(linhas).toContain('"Postado por:"');
    expect(linhas).toContain('value="Postar Mensagem"');
    expect(linhas).toContain('texto "Página 9 / 9"');
    expect(pedidos[1]).toContain('idTopico');
    expect(linhas).toContain('colunas: Título | Autor | Respostas | Última postagem |');
    expect(linhas).toContain('name=formLista:busca');
    expect(linhas).toContain('value="Cadastrar Tópico"');
    expect(linhas).toContain('(só aberta, nada enviado)');
    // Nenhum envio do formulário de novo tópico.
    expect(pedidos.some((p) => p.includes('formNovo:cadastrar'))).toBe(false);

    for (const segredo of ['FULANA', 'FULANO', 'EXEMPLO', 'GRANDE', '20209990001', 'secret', 'Mensagem secreta', '4812', '4813', '18/11/2026', '17/11/2026']) {
      expect(linhas).not.toContain(segredo);
    }
  });
});

// No formato que o diagnóstico mostrou no SIGAA do CEFET-MG (nomes e números inventados).
const PORTAL_REAL = `<form id="j_id_jsp_1_2" name="j_id_jsp_1_2" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="j_id_jsp_1_2" value="j_id_jsp_1_2"><input type="hidden" name="javax.faces.ViewState" value="j_id9">
<div class="titulo">FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM EXEMPLOS</div>
<a id="j_id_jsp_1_2:novoTopicoForum" href="#" onclick="jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:novoTopicoForum':'j_id_jsp_1_2:novoTopicoForum'},'');return false">Cadastrar novo tópico para este fórum</a>
<a id="j_id_jsp_1_2:listarTopicosForum" href="#" onclick="jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:listarTopicosForum':'j_id_jsp_1_2:listarTopicosForum'},'');return false">Visualizar todos os tópicos para este fórum</a>
<table class="listagem"><thead><tr><th>Título</th><th>Autor</th><th>Respostas</th><th>Data</th><th></th></tr></thead><tbody>
<tr class="linhaPar"><td><a id="j_id_jsp_1_2:mostrarForumMensagemCurso" href="#" onclick="jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:mostrarForumMensagemCurso':'j_id_jsp_1_2:mostrarForumMensagemCurso','idForumMensagem':'555','id':'777'},'');return false">Prova de sexta</a></td>
<td><acronym title="BELTRANO DE EXEMPLO">20209990002</acronym></td><td>2</td><td>18/11/2026 11:09:13</td><td><img src="/sigaa/img/flag_grey.png" title="Seguir este tópico"></td></tr>
</tbody></table></form>`;

const lista = (
  pagina: number,
  linhas: [string, string, string, number, string][]
) => `<form id="listagem" name="listagem" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="listagem" value="listagem"><input id="listagem:filtro" type="text" name="listagem:filtro"><input type="submit" name="listagem:buscar" value="Buscar"><input type="submit" name="listagem:voltar" value="<< Voltar">
<table class="listagem"><thead><tr><th>Título</th><th>Autor</th><th>Respostas</th><th>Última postagem</th><th></th></tr></thead><tbody>
${linhas
  .map(
    ([id, titulo, autor, n, data]) =>
      `<tr><td><a id="listagem:mostrar" href="#" onclick="jsfcljs(document.getElementById('listagem'),{'listagem:mostrar':'listagem:mostrar','idForumMensagem':'${id}','id':'777'},'');return false">${titulo}</a></td><td class="nomeUsuario">${autor}</td><td>${n}</td><td>${data}</td><td class="icon"></td></tr>`
  )
  .join('')}
</tbody></table>
<select name="listagem:j_id_jsp_5_6"><option value="0"${pagina === 1 ? ' selected' : ''}>1</option><option value="1"${pagina === 2 ? ' selected' : ''}>2</option></select>
<input type="image" name="listagem:j_id_jsp_5_7" src="/sigaa/img/avancar.gif">
<input type="hidden" name="javax.faces.ViewState" value="j_id10"></form>`;

const LISTA_1 = lista(1, [
  ['555', 'Prova de sexta', 'BELTRANO DE EXEMPLO', 2, '18/11/2026 12:00'],
  ['556', 'Outro tópico', 'CICLANA DE EXEMPLO', 0, '17/11/2026 21:55']
]);
const LISTA_2 = lista(2, [['557', 'Tópico antigo', 'FULANO DE EXEMPLO', 1, '01/03/2026 08:00']]);

const mensagem = (dia: string, nome: string, texto: string) =>
  `<tr class="bg-claro"><td>${dia}</td><td><strong>Postado por:</strong> ${nome} - 20209990009</td><td><a id="x:denMensagensTopico" href="#" onclick="jsfcljs(document.getElementById('t'),{'x:denMensagensTopico':'x:denMensagensTopico','idForumMensagem':'1'},'');return false"><img src="/sigaa/img/despublicar.png"></a></td></tr>
<tr><td class="text-center bg-super-claro"><img src="/sigaa/img/no_picture.png"></td><td>${texto}</td></tr>`;

const topico = (pagina: number, total: number, msgs: string) => `<form id="t" name="t" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="t" value="t"><table class="formulario"><tbody>${msgs}</tbody></table>
<center><span id="t:pageFirst"><img src="/sigaa/img/primeira_des.gif"></span>${
  pagina < total
    ? `<a id="t:pageNext" href="#" onclick="jsfcljs(document.getElementById('t'),{'t:pageNext':'t:pageNext'},'');return false"><img src="/sigaa/img/avancar.gif"></a><a id="t:pageLast" href="#" onclick="jsfcljs(document.getElementById('t'),{'t:pageLast':'t:pageLast'},'');return false"><img src="/sigaa/img/ultima.gif"></a>`
    : ''
}</center><center>Página ${pagina} / ${total}</center><input type="hidden" name="javax.faces.ViewState" value="j_id11"></form>
<form id="r" name="r" method="post" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="r" value="r"><input type="hidden" name="idForumMensagem" value="555">
<textarea id="r:mensagem" name="r:mensagem"></textarea><input type="submit" name="r:postarmensagens" value="Postar Mensagem"><input type="submit" name="r:voltarMsg" value="<< Voltar">
<input type="hidden" name="javax.faces.ViewState" value="j_id12"></form>`;

const NOVO_REAL = `<form id="form" name="form" method="post" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="form" value="form">
<input id="form:titulo" type="text" name="form:titulo"><textarea id="form:descricao" name="form:descricao"></textarea>
<input type="submit" name="form:cadTopicos" value="Cadastrar Tópico"><input type="submit" name="form:btnVolta" value="<< Voltar"><input type="hidden" name="javax.faces.ViewState" value="j_id13"></form>`;
const RECUSA = `<div id="painel-erros"><ul class="erros"><li>Título: Campo obrigatório não informado.</li></ul></div>`;

const TOPICO_P1 = topico(
  1,
  2,
  mensagem('18/11/2026 11:09:13', 'BELTRANO DE EXEMPLO', 'A prova é na sexta?<br>Alguém sabe a sala?') +
    mensagem('18/11/2026 12:00:00', 'CICLANA DE EXEMPLO', '<p>Sala 11, às 7h.</p>')
);
const TOPICO_P2 = topico(2, 2, mensagem('19/11/2026 08:00:00', 'FULANO DE EXEMPLO', 'Valeu!'));

describe('fórum do curso', () => {
  const nav = (): Navegador & { posts: Record<string, string>[] } => {
    const posts: Record<string, string>[] = [];
    return {
      posts,
      get: async (c) => pagina(PORTAL_REAL, 'https://sig.cefetmg.br' + c),
      post: async (_c, v) => {
        posts.push(v);
        const url = 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf';
        if ('j_id_jsp_1_2:listarTopicosForum' in v) return pagina(LISTA_1, url);
        if ('listagem:j_id_jsp_5_7.x' in v) return pagina(v['listagem:j_id_jsp_5_6'] === '1' ? LISTA_2 : LISTA_1, url);
        if ('listagem:buscar' in v)
          return pagina(
            lista(1, [['556', 'Outro tópico', 'CICLANA DE EXEMPLO', 0, '17/11/2026 21:55']]).replace(/<option value="1"[^>]*>2<\/option>/, ''),
            url
          );
        if ('t:pageNext' in v || 't:pageLast' in v) return pagina(TOPICO_P2, url);
        if ('j_id_jsp_1_2:novoTopicoForum' in v) return pagina(NOVO_REAL, url);
        if ('form:cadTopicos' in v) return pagina(v['form:titulo'] === 'RECUSAR' ? RECUSA : PORTAL_REAL, url);
        if ('r:postarmensagens' in v) return pagina(TOPICO_P1, url);
        return pagina(TOPICO_P1, url);
      }
    };
  };

  it('lê a lista completa (página 1 de 2) com o nome do autor e a última postagem', async () => {
    const f = await lerForumDoCurso(nav());
    expect(f.titulo).toBe('FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM EXEMPLOS');
    expect(f.pagina).toBe(1);
    expect(f.paginas).toBe(2);
    expect(f.topicos).toEqual([
      { id: '555', titulo: 'Prova de sexta', autor: 'BELTRANO DE EXEMPLO', respostas: 2, data: '2026-11-18T12:00:00' },
      { id: '556', titulo: 'Outro tópico', autor: 'CICLANA DE EXEMPLO', respostas: 0, data: '2026-11-17T21:55:00' }
    ]);
  });

  it('vai para a página 2 pelo select de páginas', async () => {
    const n = nav();
    const f = await lerForumDoCurso(n, { pagina: 2 });
    expect(f.pagina).toBe(2);
    expect(f.topicos.map((t) => t.id)).toEqual(['557']);
    expect(n.posts.at(-1)).toMatchObject({ 'listagem:j_id_jsp_5_6': '1', 'listagem:j_id_jsp_5_7.x': '1', 'javax.faces.ViewState': 'j_id10' });
  });

  it('busca pelo título com o formulário da lista', async () => {
    const n = nav();
    const f = await lerForumDoCurso(n, { busca: 'outro' });
    expect(f.busca).toBe('outro');
    expect(f.topicos.map((t) => t.id)).toEqual(['556']);
    expect(n.posts.at(-1)).toMatchObject({ 'listagem:filtro': 'outro', 'listagem:buscar': 'Buscar' });
    expect(n.posts.at(-1)).not.toHaveProperty('listagem:voltar');
  });

  it('lê todas as mensagens da página (várias na mesma tabela), sem a matrícula', async () => {
    const n = nav();
    const t = await abrirTopicoDoForum(n, '555');
    expect(n.posts.at(-1)).toMatchObject({ idForumMensagem: '555' });
    expect(t).toEqual({
      id: '555',
      titulo: 'Prova de sexta',
      pagina: 1,
      paginas: 2,
      mensagens: [
        { autor: 'BELTRANO DE EXEMPLO', data: '2026-11-18T11:09:13', texto: 'A prova é na sexta?\nAlguém sabe a sala?' },
        { autor: 'CICLANA DE EXEMPLO', data: '2026-11-18T12:00:00', texto: 'Sala 11, às 7h.' }
      ]
    });
    expect(JSON.stringify(t)).not.toContain('2020999');
  });

  it('avança para a página 2 das mensagens', async () => {
    const t = await abrirTopicoDoForum(nav(), '555', 2);
    expect(t.pagina).toBe(2);
    expect(t.mensagens.map((m) => m.texto)).toEqual(['Valeu!']);
  });

  it('abre um tópico da página 2 da lista', async () => {
    const t = await abrirTopicoDoForum(nav(), '557', 1, { pagina: 2 });
    expect(t.titulo).toBe('Tópico antigo');
  });

  it('tópico que não está na lista dá "não encontrado"', async () => {
    await expect(abrirTopicoDoForum(nav(), '999')).rejects.toMatchObject({ status: 404 });
  });

  it('cria tópico com os campos do formulário e confere na lista', async () => {
    const n = nav();
    const r = await criarTopicoNoForum(n, 'Outro tópico', 'Conteúdo com acentos: é, ã, ç');
    const envio = n.posts.find((p) => 'form:cadTopicos' in p)!;
    expect(envio).toMatchObject({
      'form:titulo': 'Outro tópico',
      'form:descricao': 'Conteúdo com acentos: é, ã, ç',
      'form:cadTopicos': 'Cadastrar Tópico',
      'javax.faces.ViewState': 'j_id13'
    });
    expect(envio).not.toHaveProperty('form:btnVolta');
    expect(r).toEqual({ conferido: true, id: '556' });
  });

  it('mostra a recusa do SIGAA ao criar tópico', async () => {
    await expect(criarTopicoNoForum(nav(), 'RECUSAR', 'x')).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Campo obrigatório') });
  });

  it('responde o tópico e confere a última mensagem na última página', async () => {
    const n = nav();
    const r = await responderTopicoDoForum(n, '555', 'Valeu!');
    const envio = n.posts.find((p) => 'r:postarmensagens' in p)!;
    expect(envio).toMatchObject({ 'r:mensagem': 'Valeu!', idForumMensagem: '555', 'r:postarmensagens': 'Postar Mensagem' });
    expect(envio).not.toHaveProperty('r:voltarMsg');
    expect(r.conferido).toBe(true);
    expect(r.topico.pagina).toBe(2);
  });

  it('avisa quando a resposta não aparece no fim do tópico', async () => {
    const r = await responderTopicoDoForum(nav(), '555', 'Outra coisa');
    expect(r.conferido).toBe(false);
  });

  it('lê data e hora do SIGAA', () => {
    expect(dataHora('09/11/2026 10:57:37')).toBe('2026-11-09T10:57:37');
    expect(dataHora('17/11/2026 21:55')).toBe('2026-11-17T21:55:00');
    expect(dataHora('sem data')).toBeNull();
  });
});
