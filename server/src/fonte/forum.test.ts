import { describe, expect, it } from 'vitest';
import { SigaaPageIFSC } from 'sigaa-api-cefet';
import { formatoDoForum } from './forum.js';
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

    for (const segredo of ['FULANA', 'EXEMPLO', '20209990001', 'secret', 'Mensagem secreta', '4812', '18/11/2026']) {
      expect(linhas).not.toContain(segredo);
    }
  });
});
