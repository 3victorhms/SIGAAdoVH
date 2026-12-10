import { describe, expect, it } from 'vitest';
import { SigaaPageIFSC } from 'sigaa-api-cefet';
import { abrirDoMenu, itensDoMenu, resumoDoMenu, type Navegador } from './portal.js';
import {
  buscarEstruturaDoCurso,
  lerEstrutura,
  emitirDeclaracao,
  melhorOpcao,
  escolherEstrutura,
  lerResumoEstrutura,
  lerVisualizacao,
  listarCalendarios,
  listarEstruturas,
  limparDeclaracao
} from './telas.js';

// HTML montado a partir das telas do SIGAA do CEFET-MG (sem dados pessoais).
const pagina = (body: string, url = 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf') =>
  new SigaaPageIFSC({ url: new URL(url), body, headers: {}, statusCode: 200, requestOptions: { method: 'GET', headers: {} } });

const PORTAL = `<form id="menu:form_menu_discente" name="menu:form_menu_discente" method="post" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="menu:form_menu_discente" value="menu:form_menu_discente"><input type="hidden" name="id" value="123">
<input type="hidden" name="jscook_action"><input type="hidden" name="javax.faces.ViewState" value="j_id9">
<div id="menu-dropdown"><script type="text/javascript">var menu = [
[null,'Ensino',null,null,null,
 ['<img src="/sigaa/img/icones/ensino_menu.gif">','Consultar Calendário Acadêmico','javascript:void(0)',null,'menu_form_menu_discente_j_id_jsp_1051466817_98_menu:A]#{calendario.iniciarBusca}'],
 ['<img src="/sigaa/img/icones/ensino_menu.gif">','Emitir Declaração de Vínculo','javascript:void(0)',null,'menu_form_menu_discente_j_id_jsp_1051466817_98_menu:A]#{declaracaoVinculo.emitirDeclaracao}'],
 ['<img src="/sigaa/img/icones/ensino_menu.gif">','Estruturas Curriculares','javascript:void(0)',null,'menu_form_menu_discente_j_id_jsp_1051466817_98_menu:A]#{curriculo.popularBuscaDiscente}']
]];cmDraw('menu-dropdown', menu, 'hbr', cmThemeOffice);</script></div></form>`;

const LINK = (id: string) =>
  `<a href="#" onclick="jsfcljs(document.getElementById('form'),{'form:ver':'form:ver','id':'${id}'},'');return false"><img src="/sigaa/img/view.gif" title="Visualizar"></a>`;

describe('menu do portal', () => {
  it('acha os itens pelo texto, sem acento', () => {
    const itens = itensDoMenu(pagina(PORTAL), /calendario academico/i);
    expect(itens).toEqual([
      { rotulo: 'Consultar Calendário Acadêmico', acao: 'menu_form_menu_discente_j_id_jsp_1051466817_98_menu:A]#{calendario.iniciarBusca}', link: null }
    ]);
  });

  it('envia o formulário do menu com a ação do item', async () => {
    const pedidos: { caminho: string; valores?: Record<string, string> }[] = [];
    const nav: Navegador = {
      get: async (caminho) => (pedidos.push({ caminho }), pagina(PORTAL)),
      post: async (caminho, valores) => (pedidos.push({ caminho, valores }), pagina('<p>ok</p>'))
    };
    await abrirDoMenu(nav, /declaracao de vinculo/i);
    expect(pedidos[1]).toEqual({
      caminho: 'https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf',
      valores: {
        'menu:form_menu_discente': 'menu:form_menu_discente',
        id: '123',
        jscook_action: 'menu_form_menu_discente_j_id_jsp_1051466817_98_menu:A]#{declaracaoVinculo.emitirDeclaracao}',
        'javax.faces.ViewState': 'j_id9'
      }
    });
  });

  it('sem o item, devolve null', async () => {
    const nav: Navegador = { get: async () => pagina(PORTAL), post: async () => pagina('') };
    expect(await abrirDoMenu(nav, /historico escolar/i)).toBeNull();
  });
});

describe('calendário acadêmico', () => {
  it('lista os calendários por ano', () => {
    const lista =
      pagina(`<form id="form" action="/sigaa/x.jsf"><input type="hidden" name="form" value="form"></form><table class="listagem"><caption>Lista de Calendários</caption>
      <tr><td colspan="2">Calendário 2027</td></tr><tr><td>ENSINO PRESENCIAL</td><td>${LINK('27')}</td></tr>
      <tr><td colspan="2">Calendário 2026</td></tr><tr><td>ENSINO PRESENCIAL</td><td>${LINK('26')}</td></tr></table>`);
    expect(listarCalendarios(lista).map((l) => [l.ano, l.nome])).toEqual([
      ['2027', 'ENSINO PRESENCIAL'],
      ['2026', 'ENSINO PRESENCIAL']
    ]);
  });

  it('lê períodos e bimestres', () => {
    const linha = (a: string, b: string) => `<tr><td>${a}</td><td>${b}</td></tr>`;
    const ver =
      pagina(`<table><tr><th>Unidade Responsável:</th><td>COORDENAÇÃO DE REGISTRO ACADÊMICO - TM</td></tr><tr><th>Nível de Ensino:</th><td>TÉCNICO INTEGRADO</td></tr></table>
      <table class="formulario"><caption>Calendário Acadêmico</caption>
      <tr><th>Ano:</th><td>2026</td></tr><tr><th>Período Letivo:</th><td>De 23/02/2026 até 09/12/2026</td></tr>
      <tr><th>Período de Confirmação de Vínculo dos Discentes:</th><td>De 02/02/2026 até 22/02/2026</td></tr>
      <tr><td colspan="2" class="subFormulario">Calendário das Unidades:</td></tr>
      <tr><td colspan="2"><table class="subFormulario">
        <tr><td colspan="2">1o. Bimestre</td></tr>${linha('Início do 1o. Bimestre', '23/02/2026')}${linha('Fim do 1o. Bimestre', '08/05/2026')}${linha('Fim do Período de Lançamento de Notas', '09/12/2026')}
        <tr><td colspan="2">4o. Bimestre</td></tr>${linha('Início do 4o. Bimestre', '05/10/2026')}${linha('Fim do 4o. Bimestre', '04/12/2026')}
      </table></td></tr></table>`);
    const c = lerVisualizacao(ver, ['2026', '2025']);
    expect(c.ano).toBe('2026');
    expect(c.nivel).toBe('TÉCNICO INTEGRADO');
    expect(c.periodos).toEqual([
      { nome: 'Período Letivo', inicio: '2026-02-23', fim: '2026-12-09' },
      { nome: 'Período de Confirmação de Vínculo dos Discentes', inicio: '2026-02-02', fim: '2026-02-22' }
    ]);
    expect(c.etapas.map((e) => [e.nome, e.inicio, e.fim, e.eventos.length])).toEqual([
      ['1º bimestre', '2026-02-23', '2026-05-08', 3],
      ['4º bimestre', '2026-10-05', '2026-12-04', 2]
    ]);
  });
});

describe('estrutura curricular', () => {
  const linha = (curso: string, cod: string, ano: string) =>
    `<tr><td>${curso}</td><td>${cod}</td><td>${ano}</td><td>4680 h</td><td>Sim</td><td>${LINK(cod)}</td></tr>`;
  const lista = pagina(`<form id="form" action="/sigaa/x.jsf"></form><table class="listagem"><tbody>
    ${linha('TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS', 'DS2027', '2027')}
    ${linha('TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS', '11309', '2017')}
    ${linha('TÉCNICO DE NÍVEL MÉDIO EM EDIFICAÇÕES', 'EDF2025', '2025')}</tbody></table>`);

  it('escolhe a do curso em vigor no ano de entrada', () => {
    const linhas = listarEstruturas(lista);
    expect(linhas).toHaveLength(3);
    expect(escolherEstrutura(linhas, 'Técnico de Nível Médio em Desenvolvimento de Sistemas', 2024)?.codigo).toBe('11309');
    expect(escolherEstrutura(linhas, 'Técnico de Nível Médio em Desenvolvimento de Sistemas', 2027)?.codigo).toBe('DS2027');
    expect(escolherEstrutura(linhas, 'Técnico de Nível Médio em Edificações', 2026)?.codigo).toBe('EDF2025');
  });

  it('lê o resumo com as disciplinas de cada ano', () => {
    const r = pagina(`<table class="formulario"><caption>Resumo da Estrutura Curricular</caption>
      <tr><th>Código:</th><td>DS2027</td></tr><tr><th>Curso:</th><td>TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS</td></tr><tr><th>Turno:</th><td>Matutino</td></tr>
      <tr><td colspan="2">1º Ano</td></tr><tr><td>7FG.143 - ARTES</td><td>80 h</td></tr><tr><td>7DSIS.013 - FUNDAMENTOS DA PROGRAMAÇÃO</td><td>160 h</td></tr>
      <tr><td colspan="2">2º Ano</td></tr><tr><td>7FG.161 - QUÍMICA - 2ª SÉRIE</td><td>80 h</td></tr></table>`);
    expect(lerResumoEstrutura(r)).toEqual({
      codigo: 'DS2027',
      curso: 'Técnico de Nível Médio em Desenvolvimento de Sistemas',
      turno: 'Matutino',
      anos: [
        {
          ano: 1,
          disciplinas: [
            { codigo: '7FG.143', nome: 'Artes', cargaHoraria: 80 },
            { codigo: '7DSIS.013', nome: 'Fundamentos da Programação', cargaHoraria: 160 }
          ]
        },
        { ano: 2, disciplinas: [{ codigo: '7FG.161', nome: 'Química — 2ª série', cargaHoraria: 80 }] }
      ]
    });
  });
});

describe('resumo da estrutura em outros formatos', () => {
  it('ano na legenda de cada tabela e código e nome em colunas separadas', () => {
    const r = pagina(`<table class="formulario"><caption>Resumo da Estrutura Curricular</caption>
      <tr><th>Código:</th><td>DS2027</td></tr><tr><th>Curso:</th><td>DESENVOLVIMENTO DE SISTEMAS</td></tr><tr><th>Turno:</th><td>Matutino</td></tr>
      <tr><td colspan="2"><table class="subFormulario"><caption>1º Ano</caption><thead><tr><th>Código</th><th>Componente</th><th>CH</th></tr></thead>
        <tbody><tr><td>7FG.143</td><td>ARTES</td><td>80</td></tr><tr><td>7DSIS.013</td><td>FUNDAMENTOS DA PROGRAMAÇÃO</td><td>160</td></tr></tbody></table></td></tr>
      <tr><td colspan="2"><table class="subFormulario"><caption>2º Ano</caption>
        <tbody><tr><td>7FG.161</td><td>QUÍMICA - 2ª SÉRIE</td><td>80h</td></tr></tbody></table></td></tr></table>`);
    const e = lerResumoEstrutura(r);
    expect(e.anos.map((a) => [a.ano, a.disciplinas.map((d) => [d.codigo, d.cargaHoraria])])).toEqual([
      [
        1,
        [
          ['7FG.143', 80],
          ['7DSIS.013', 160]
        ]
      ],
      [2, [['7FG.161', 80]]]
    ]);
    expect(e.anos[0]!.disciplinas[1]!.nome).toBe('Fundamentos da Programação');
  });
});

describe('boletim oficial pela lista de anos', () => {
  it('clica no ano e lê os totais', async () => {
    const { lerBoletimOficial } = await import('./telas.js');
    const menu = pagina(
      `<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{boletim.emitir}">Emitir Boletim</a></li></ul></li></ul></div></body></html>`
    );
    const anos =
      pagina(`<html><body><h2>Portal do Discente &gt; Emissão de Boletim</h2><form id="form" name="form" action="/sigaa/portais/discente/discente.jsf">
<input type="hidden" name="form" value="form"><table class="listagem"><caption>Anos Escolares</caption><thead><tr><th>Ano</th><th>Situação</th><th></th></tr></thead><tbody>
<tr><td>2025</td><td>APROVADO</td><td><a href="#" onclick="jsfcljs(document.getElementById('form'),{'form:ver':'form:ver','ano':'2025'},'');return false">Ver</a></td></tr>
<tr><td>2026</td><td>MATRICULADO</td><td><a href="#" onclick="jsfcljs(document.getElementById('form'),{'form:ver':'form:ver','ano':'2026'},'');return false">Ver</a></td></tr>
</tbody></table></form></body></html>`);
    const boletim = pagina(
      '<html><body><h2>Boletim Escolar - 2026</h2><table><tr><td>Total de Faltas:</td><td>156</td></tr><tr><td>Percentual de Faltas:</td><td>16%</td></tr></table></body></html>'
    );
    const enviados: Record<string, string>[] = [];
    const nav: Navegador = { get: async () => menu, post: async (_u, v) => (enviados.push(v), enviados.length === 1 ? anos : boletim) };
    expect(await lerBoletimOficial(nav, '2026')).toEqual({ total: 156, percentual: 16 });
    expect(enviados[1]!.ano).toBe('2026');
  });
});

describe('declaração', () => {
  it('tira scripts e botões e aponta imagens para o SIGAA', () => {
    const html = limparDeclaracao(
      pagina(
        `<html><head><link rel="stylesheet" href="/sigaa/css/declaracao.css"></head><body><div id="conteudo"><img src="/sigaa/img/brasao.png"><h2>DECLARAÇÃO</h2>
        <p onclick="alert(1)">Código de verificação: ABC123</p><script>alert(2)</script><form><input type="button" value="Imprimir"></form></div></body></html>`,
        'https://sig.cefetmg.br/sigaa/declaracao.jsf'
      ),
      'N0NCE'
    );
    expect(html).toContain('<base href="https://sig.cefetmg.br/">');
    expect(html).toContain('https://sig.cefetmg.br/sigaa/css/declaracao.css');
    expect(html).toContain('Código de verificação: ABC123');
    expect(html).not.toMatch(/alert|onclick|type="button"/);
    expect(html).toContain('<script nonce="N0NCE">');
  });
});

describe('menu do portal em outros formatos', () => {
  const portal = (script: string) =>
    ({
      url: new URL('https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf'),
      body: `<html><head><title>SIGAA - Portal do Discente</title></head><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form><script type="text/javascript"><!--\n${script}\n--></script></body></html>`,
      $: () => ({ each: () => undefined })
    }) as unknown as Parameters<typeof itensDoMenu>[0];

  it('acha itens dentro de "Ensino", com a ação no 3º campo, entidades e comentários', () => {
    const p = portal(`var menu_form_menu_discente_j_id_jsp_1_98_menu =
[[null, 'Ensino', null, null, null,
  [null, 'Consultar Minhas Notas', 'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{ relatorioNotasAluno.gerarRelatorio }', null, null],
  _cmSplit,
  [null, 'Calend&aacute;rio Acad\u00eamico', 'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{calendario.iniciarBusca}', null, null], // comentário
  [null, 'Documentos', null, null, null,
    [null, 'Emitir Atestado de Matr\\u00edcula', 'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{atestadoMatricula.gerar}', null, null],
    [null, 'Declara\u00e7\u00e3o de V\u00ednculo', 'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitirDeclaracao}', null, null]
  ]
 ],
 [null, 'Outros', null, null, null, [null, 'Estrutura Curricular', '/sigaa/graduacao/curriculo/lista.jsf', null, null]]
];
cmDraw ('menu_form_menu_discente_j_id_jsp_1_98_menu', menu_form_menu_discente_j_id_jsp_1_98_menu, 'hbr', cmThemeOffice, 'ThemeOffice');`);
    expect(itensDoMenu(p, /calendario academico/i)).toEqual([
      { rotulo: 'Calendário Acadêmico', acao: 'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{calendario.iniciarBusca}', link: null }
    ]);
    expect(itensDoMenu(p, /declaracao de vinculo|atestado de matricula/i).map((i) => i.acao)).toEqual([
      'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{atestadoMatricula.gerar}',
      'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitirDeclaracao}'
    ]);
    expect(itensDoMenu(p, /estruturas? curricular/i)).toEqual([{ rotulo: 'Estrutura Curricular', acao: null, link: '/sigaa/graduacao/curriculo/lista.jsf' }]);
    const resumo = resumoDoMenu(p);
    expect(resumo.itens).toContain('Ensino | ');
    expect(resumo.itens).toContain('  Calendário Acadêmico [ação]');
    expect(resumo.titulo).toBe('SIGAA - Portal do Discente');
  });
});

describe('menu desenhado a partir de HTML', () => {
  it('acha o item pelo texto com acento em entidade e usa a ação do próprio link', () => {
    const body = `<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente"></form>
<div id="menu_form_menu_discente_j_id_jsp_1_98_menu" style="display:none"><ul>
<li><span></span><a href="#">Ensino</a><ul>
  <li><span></span><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{calendario.iniciarBusca}">Calend&#225;rio Acad&#234;mico</a></li>
  <li><span></span><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{curriculo.popularBuscaDiscente}">Estrutura Curricular</a></li>
  <li><span></span><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{cursoBusca.buscar}">Consultar Curso</a></li>
  <li><span></span><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitir}">Declara&#231;&#227;o de V&#237;nculo</a></li>
</ul></li></ul></div>
<script>cmDrawFromText('menu_form_menu_discente_j_id_jsp_1_98_menu', 'hbr', cmThemeOffice, 'ThemeOffice');</script></body></html>`;
    const p = pagina(body);
    expect(itensDoMenu(p, /calendario academico/i)[0]!.acao).toBe('menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{calendario.iniciarBusca}');
    expect(itensDoMenu(p, /estruturas? curricular/i)[0]!.acao).toBe('menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{curriculo.popularBuscaDiscente}');
    expect(itensDoMenu(p, /declaracao de vinculo|atestado de matricula/i)[0]!.acao).toBe(
      'menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitir}'
    );
    expect(resumoDoMenu(p).itensHtml).toContain('Calendário Acadêmico → #{calendario.iniciarBusca}');
  });
});

describe('estrutura curricular listada direto, com o filtro de curso vazio', () => {
  // Formato da tela real (lista.jsf): formulário "form" com o filtro de curso e a lista embaixo.
  const LISTA = `<html><body><form id="form" name="form" action="/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf" method="post">
<input type="hidden" name="form" value="form"><input type="hidden" name="form:j_id_jsp_1227401537_2" value="">
<h3>Busca de Estrutura Curricular</h3>Curso:
<select name="form:curso" id="form:curso"><option value="0">-- SELECIONE --</option><option value="11">EDIFICAÇÕES (INTEGRADO) - TIMÓTEO</option>
<option value="22">DESENVOLVIMENTO DE SISTEMAS (INTEGRADO) - TIMÓTEO</option></select>
<input type="checkbox" name="form:filtroAtivas" value="true">
<input type="submit" name="form:buscar" value="Buscar"><input type="submit" name="form:cancelar" value="Cancelar">
<table class="listagem"><caption>Estruturas Curriculares (1)</caption><tbody>
<tr><td>DESENVOLVIMENTO DE SISTEMAS (INTEGRADO) - TIMÓTEO</td><td>DSI-2024</td><td>2024</td><td>1</td><td>Sim</td>
<td><a href="#" title="Visualizar Estrutura" onclick="if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('form'),{'form:j_id_jsp_1227401537_9':'form:j_id_jsp_1227401537_9','id':'77'},'');}return false"><img src="/sigaa/img/view.gif"></a></td></tr>
</tbody></table><input type="hidden" name="javax.faces.ViewState" value="j_id5"></form></body></html>`;

  it('manda o curso do aluno no filtro ao abrir a estrutura', async () => {
    const lista = pagina(LISTA, 'https://sig.cefetmg.br/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf');
    const enviados: Record<string, string>[] = [];
    const menu = pagina(
      `<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{estruturaCurricular.listar}">Estruturas Curriculares</a></li></ul></li></ul></div></body></html>`
    );
    const nav: Navegador = {
      get: async () => menu,
      post: async (_url, v) => {
        enviados.push(v);
        return enviados.length === 1 ? lista : pagina('<html><body>nada</body></html>');
      }
    };
    await expect(lerEstrutura(nav, 'Técnico em Desenvolvimento de Sistemas', 2024)).rejects.toThrow();
    const clique = enviados[1]!;
    expect(clique['form:curso']).toBe('22');
    expect(clique.id).toBe('77');
    expect(clique['form:j_id_jsp_1227401537_9']).toBe('form:j_id_jsp_1227401537_9');
    expect(clique).not.toHaveProperty('form:filtroAtivas');
    expect(clique).not.toHaveProperty('form:buscar');
  });

  it('outro curso: busca pelo valor e abre a versão pedida com o mesmo curso no filtro', async () => {
    const lista = pagina(LISTA, 'https://sig.cefetmg.br/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf');
    const deEdificacoes = pagina(
      LISTA.replace('DESENVOLVIMENTO DE SISTEMAS (INTEGRADO) - TIMÓTEO</td><td>DSI-2024', 'EDIFICAÇÕES (INTEGRADO) - TIMÓTEO</td><td>EDI-2022').replace(
        '<td>2024</td>',
        '<td>2022</td>'
      ),
      'https://sig.cefetmg.br/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf'
    );
    const resumo = pagina(`<table><caption>Resumo da Estrutura Curricular</caption><tr><th>Código:</th><td>EDI-2022</td></tr>
      <tr><td colspan="2">1º Ano</td></tr><tr><td>7EDI.001 - DESENHO</td><td>80 h</td></tr></table>`);
    const menu = pagina(
      `<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{estruturaCurricular.listar}">Estruturas Curriculares</a></li></ul></li></ul></div></body></html>`
    );
    const enviados: Record<string, string>[] = [];
    const respostas = [lista, deEdificacoes, resumo];
    const nav: Navegador = { get: async () => menu, post: async (_u, v) => (enviados.push(v), respostas[enviados.length - 1]!) };
    const r = await lerEstrutura(nav, 'Técnico em Desenvolvimento de Sistemas', 2024, { curso: '11', codigo: 'EDI-2022' });
    expect(enviados[1]!['form:curso']).toBe('11');
    expect(enviados[1]!['form:buscar']).toBe('Buscar');
    expect(enviados[2]!['form:curso']).toBe('11');
    expect(r.estrutura.codigo).toBe('EDI-2022');
    expect(r.curso).toBe('11');
    expect(r.cursoDoAluno).toBe('22');
    expect(r.codigoDoAluno).toBeNull();
    expect(r.cursos.map((c) => c.valor)).toEqual(['11', '22']);
  });
});

describe('lista de estruturas com cursos misturados', () => {
  it('as versões mostradas são só as do curso escolhido', async () => {
    const linha = (curso: string, codigo: string, ano: number, id: number) =>
      `<tr><td>${curso}</td><td>${codigo}</td><td>${ano}</td><td>1</td><td>Sim</td><td><a href="#" title="Visualizar Estrutura" onclick="if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('form'),{'form:ver':'form:ver','id':'${id}'},'');}return false"><img src="/sigaa/img/view.gif"></a></td></tr>`;
    const lista = pagina(
      `<html><body><form id="form" name="form" action="/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf"><input type="hidden" name="form" value="form">
<select name="form:curso"><option value="0">-- SELECIONE --</option><option value="22" selected>TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS - 7DSIS (INTEGRADO)</option><option value="11">TÉCNICO DE NÍVEL MÉDIO EM EDIFICAÇÕES</option></select>
<table class="listagem"><tbody>
${linha('TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS - 7DSIS (INTEGRADO)', '11309', 2017, 1)}
${linha('TÉCNICO DE NÍVEL MÉDIO EM EDIFICAÇÕES', 'EDF2025', 2025, 2)}
${linha('TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS - 7DSIS (INTEGRADO)', 'DS2027', 2027, 3)}
</tbody></table></form></body></html>`,
      'https://sig.cefetmg.br/sigaa/ensino/tecnico_integrado/estrutura/lista.jsf'
    );
    const menu = pagina(
      `<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{estruturaCurricular.listar}">Estruturas Curriculares</a></li></ul></li></ul></div></body></html>`
    );
    const resumo = pagina(`<table><caption>Resumo da Estrutura Curricular</caption><tr><th>Código:</th><td>11309</td></tr>
      <tr><td colspan="2">1º Ano</td></tr><tr><td>7FG.143 - ARTES</td><td>80 h</td></tr></table>`);
    let n = 0;
    const nav: Navegador = { get: async () => menu, post: async () => (n++ === 0 ? lista : resumo) };
    const r = await lerEstrutura(nav, 'Técnico de Nível Médio em Desenvolvimento de Sistemas', 2024);
    expect(r.versoes.map((v) => v.codigo)).toEqual(['11309', 'DS2027']);
    expect(r.codigoDoAluno).toBe('11309');
  });
});

describe('estrutura curricular pela busca', () => {
  it('escolhe o curso do aluno e aperta Buscar', async () => {
    const busca = pagina(
      `<html><body><div class="erros">form:curso: Campo obrigatório não informado</div>
<form id="form" name="form" action="/sigaa/geral/estrutura_curricular/busca_geral.jsf" method="post">
<input type="hidden" name="form" value="form"><input type="checkbox" name="form:checkCurso" value="true">
<select name="form:curso"><option value="0">-- SELECIONE --</option><option value="11">TÉCNICO EM EDIFICAÇÕES - TIMÓTEO</option>
<option value="22">TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS - TIMÓTEO</option></select>
<input type="submit" name="form:buscar" value="Buscar"><input type="submit" name="form:cancelar" value="Cancelar">
<input type="hidden" name="javax.faces.ViewState" value="j_id3"></form></body></html>`,
      'https://sig.cefetmg.br/sigaa/geral/estrutura_curricular/busca_geral.jsf'
    );
    const enviados: [string, Record<string, string>][] = [];
    const nav: Navegador = { get: async () => busca, post: async (url, v) => (enviados.push([url, v]), busca) };
    await buscarEstruturaDoCurso(nav, busca, 'TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS');
    expect(enviados[0]![0]).toBe('https://sig.cefetmg.br/sigaa/geral/estrutura_curricular/busca_geral.jsf');
    expect(enviados[0]![1]).toEqual({ form: 'form', 'form:curso': '22', 'form:checkCurso': 'true', 'form:buscar': 'Buscar', 'javax.faces.ViewState': 'j_id3' });
  });

  it('acha a opção mesmo com nomes um pouco diferentes', () => {
    const op = [{ texto: 'EDIFICAÇÕES' }, { texto: 'DESENVOLVIMENTO DE SISTEMAS (INTEGRADO) - TIMÓTEO' }];
    expect(melhorOpcao(op, 'Técnico em Desenvolvimento de Sistemas')).toBe(op[1]);
    expect(melhorOpcao(op, 'Mecatrônica')).toBeNull();
  });
});

describe('declaração que já vem em PDF pelo menu', () => {
  it('baixa como arquivo e devolve o PDF', async () => {
    const { writeFile } = await import('node:fs/promises');
    const portal =
      pagina(`<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitir}">Declara&#231;&#227;o de V&#237;nculo</a></li></ul></li></ul></div></body></html>`);
    let pedidos = 0;
    const nav = {
      get: async () => portal,
      post: async () => {
        throw new Error('não devia abrir como página');
      },
      baixarPorPost: async (_url: string, valores: Record<string, string>, destino: string) => {
        pedidos++;
        expect(valores.jscook_action).toBe('menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitir}');
        await writeFile(destino, '%PDF-1.4 teste');
        return destino;
      }
    };
    const doc = await emitirDeclaracao(nav);
    expect(doc.tipo).toBe('pdf');
    expect(doc.conteudo.toString()).toBe('%PDF-1.4 teste');
    expect(pedidos).toBe(1);
  });

  it('quando vem uma página, usa a mesma resposta sem mandar o formulário de novo', async () => {
    const { writeFile } = await import('node:fs/promises');
    const portal =
      pagina(`<html><body><form id="menu:form_menu_discente" name="menu:form_menu_discente" action="/sigaa/portais/discente/discente.jsf"><input type="hidden" name="jscook_action"></form>
<div style="display:none"><ul><li><a href="#">Ensino</a><ul><li><a href="menu_form_menu_discente_j_id_jsp_1_98_menu:A]#{declaracaoVinculo.emitir}">Declara&#231;&#227;o de V&#237;nculo</a></li></ul></li></ul></div></body></html>`);
    let pedidos = 0;
    const nav = {
      get: async () => portal,
      post: async () => {
        throw new Error('não devia mandar o formulário de novo');
      },
      baixarPorPost: async (_url: string, _valores: Record<string, string>, destino: string) => {
        pedidos++;
        await writeFile(
          destino,
          '<html><body><div id="conteudo"><h2>DECLARAÇÃO</h2><p>Declaramos o vínculo do aluno. Código de verificação: X.</p></div></body></html>'
        );
        return destino;
      }
    };
    const doc = await emitirDeclaracao(nav);
    expect(doc.tipo).toBe('html');
    expect(doc.conteudo.toString('utf8')).toContain('DECLARAÇÃO');
    expect(pedidos).toBe(1);
  });
});

describe('boletim oficial', () => {
  it('lê o total e o percentual de faltas do Boletim Escolar', async () => {
    const { totaisDoBoletim } = await import('./telas.js');
    const p = pagina(`<html><body><h2>Boletim Escolar - 2026</h2><table><tr><td>Total de Faltas:</td><td>156</td></tr>
<tr><td>Percentual de Faltas:</td><td>16%</td></tr></table></body></html>`);
    expect(totaisDoBoletim(p)).toEqual({ total: 156, percentual: 16 });
    expect(totaisDoBoletim(pagina('<html><body>nada</body></html>'))).toBeNull();
  });
});
