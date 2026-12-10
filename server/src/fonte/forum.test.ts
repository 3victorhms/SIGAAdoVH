import { describe, expect, it } from 'vitest';
import { SigaaPageIFSC } from 'sigaa-api-cefet';
import { abrirTopicoDoForum, dataHora, formatoDoForum, lerForumDoCurso } from './forum.js';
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
<table class="listagem"><thead><tr><th>Título</th><th>Autor</th><th>Respostas</th><th>Data</th><th></th></tr></thead><tbody>
<tr class="linhaPar"><td><a id="j_id_jsp_1_2:mostrarForumMensagemCurso" href="#" onclick="jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:mostrarForumMensagemCurso':'j_id_jsp_1_2:mostrarForumMensagemCurso','idForumMensagem':'555','id':'777'},'');return false">Prova de sexta</a></td>
<td><acronym title="BELTRANO DE EXEMPLO">20209990002</acronym></td><td>2</td><td>18/11/2026 11:09:13</td><td><img src="/sigaa/img/flag_grey.png" title="Seguir este tópico"></td></tr>
<tr class="linhaImpar"><td><a href="#" onclick="jsfcljs(document.getElementById('j_id_jsp_1_2'),{'j_id_jsp_1_2:mostrarForumMensagemCurso':'j_id_jsp_1_2:mostrarForumMensagemCurso','idForumMensagem':'556','id':'777'},'');return false">Outro tópico</a></td>
<td><acronym title="CICLANA DE EXEMPLO">20209990003</acronym></td><td>0</td><td>17/11/2026 21:55:44</td><td></td></tr>
</tbody></table></form>`;

const TOPICO_REAL = `<table class="formulario"><tbody><tr class="bg-claro"><td>18/11/2026 11:09:13</td><td><strong>Postado por:</strong> BELTRANO DE EXEMPLO - 20209990002</td><td><a href="#"><img src="/sigaa/img/despublicar.png"></a></td></tr>
<tr><td class="text-center bg-super-claro"><img src="/sigaa/img/no_picture.png"></td><td>A prova é na sexta?<br>Alguém sabe a sala?</td></tr></tbody></table>
<table class="formulario"><tbody><tr class="bg-claro"><td>18/11/2026 12:00:00</td><td><strong>Postado por:</strong> CICLANA DE EXEMPLO - 20209990003</td><td></td></tr>
<tr><td class="text-center bg-super-claro"><img src="/sigaa/img/no_picture.png"></td><td><p>Sala 11, às 7h.</p></td></tr></tbody></table>
<center>Página 1 / 2</center>`;

describe('fórum do curso', () => {
  const nav = (): Navegador & { posts: Record<string, string>[] } => {
    const posts: Record<string, string>[] = [];
    return {
      posts,
      get: async (c) => pagina(PORTAL_REAL, 'https://sig.cefetmg.br' + c),
      post: async (_c, valores) => {
        posts.push(valores);
        return pagina(TOPICO_REAL, 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf');
      }
    };
  };

  it('lê os tópicos do portal com o nome do autor, sem a matrícula', async () => {
    const f = await lerForumDoCurso(nav());
    expect(f.titulo).toBe('FÓRUM DO CURSO DE TÉCNICO DE NÍVEL MÉDIO EM EXEMPLOS');
    expect(f.topicos).toEqual([
      { id: '555', titulo: 'Prova de sexta', autor: 'BELTRANO DE EXEMPLO', respostas: 2, data: '2026-11-18T11:09:13' },
      { id: '556', titulo: 'Outro tópico', autor: 'CICLANA DE EXEMPLO', respostas: 0, data: '2026-11-17T21:55:44' }
    ]);
    expect(JSON.stringify(f)).not.toContain('2020999');
  });

  it('abre o tópico pelo link do portal e lê as mensagens com as quebras de linha', async () => {
    const n = nav();
    const t = await abrirTopicoDoForum(n, '555');
    expect(n.posts[0]).toMatchObject({ idForumMensagem: '555' });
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
  });

  it('tópico que não está no portal dá "não encontrado"', async () => {
    await expect(abrirTopicoDoForum(nav(), '999')).rejects.toMatchObject({ status: 404 });
  });

  it('lê data e hora do SIGAA', () => {
    expect(dataHora('09/11/2026 10:57:37')).toBe('2026-11-09T10:57:37');
    expect(dataHora('sem data')).toBeNull();
  });
});
