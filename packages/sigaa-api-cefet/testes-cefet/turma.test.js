const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaCourseStudent } = require(dist + '/courses/sigaa-course-student');
const P = SigaaCourseStudent.prototype;
const parser = new SigaaParser();
const pagina = (body) => new SigaaPageIFSC({ url: new URL('https://sig.cefetmg.br/sigaa/ava/index.jsf'), body, headers: {}, statusCode: 200, requestOptions: { method: 'POST', headers: {} } });
const fake = (paginas) => ({ parser, getCourseSubMenu: async (r) => { if (!paginas[r]) throw new Error('SIGAA: Course sub menu button not found.'); return paginas[r]; } });

(async () => {
  // ---- Frequência (formato CEFET) ----
  const freq = pagina(`<div id="conteudo"><form><fieldset><legend>Mapa de Frequências</legend>
  <table class="listing"><thead><tr><th>Data</th><th>Situação</th></tr></thead><tbody>
  <tr class="linhaPar"><td class="first">25/02/2026</td><td>Presente</td></tr>
  <tr class="linhaImpar"><td class="first">22/04/2026</td><td><span>Não Registrada</span></td></tr>
  <tr class="linhaPar"><td class="first">31/08/2026</td><td>2 Falta(s)</td></tr>
  <tr class="linhaImpar"><td class="first">14/09/2026</td><td>2 Falta(s)</td></tr>
  </tbody></table>
  <div class="botoes-show"><div class="botoes-show"><b>Total de Faltas:</b> 14</div></div>
  </fieldset></form></div>`);
  const f = await P.getAbsence.call(fake({ 'Frequência': freq }));
  assert.strictEqual(f.totalAbsences, 14);
  assert.strictEqual(f.maxAbsences, null);
  assert.deepStrictEqual(f.list.map((d) => d.numOfAbsences), [0, 2, 2]);
  assert.strictEqual(f.notRegistered.length, 1);
  assert.deepStrictEqual(f.statistics, [{ label: 'Total de Faltas', value: '14' }]);
  console.log('ok  frequência: total 14, máximo null, 3 dias registrados, 1 não registrada, estatísticas lidas');

  // ---- Participantes (formato CEFET) ----
  const prof = (nome, email) => `<tr class="odd"><td width="47"><img src="/sigaa/img/no_picture.png"></td>
    <td valign="top"><strong>${nome}</strong><br>Departamento: <em>DEPARTAMENTO DE COMPUTAÇÃO - TM</em><br>Formação: <em>MESTRADO</em><br>E-Mail: <em>${email}</em></td></tr>`;
  const aluno = (nome, mat) => `<td width="47"><img src="/sigaa/verFoto?idFoto=1&key=a"></td>
    <td valign="top"><strong>${nome} <a class="naoImprimir" onclick="A4J.AJAX.Submit('f',event,{'parameters':{'idPessoa':1}})"><img src="/sigaa/img/view.png"></a></strong><br>
    Curso: <em>TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS</em><br>Matrícula: <em>${mat}</em></td><td></td>`;
  const part = pagina(`<div id="conteudo"><form>
    <fieldset><legend>Docentes (2)</legend></fieldset>
    <table class="participantes"><tbody>${prof('PROFESSOR UM', 'um@cefetmg.br')}${prof('PROFESSORA DOIS', 'dois@cefetmg.br')}</tbody></table>
    <fieldset><legend>Discentes (3)</legend></fieldset>
    <table class="participantes"><tbody><tr class="odd">${aluno('ALUNO A', '111')}${aluno('ALUNA B', '222')}</tr><tr class="even">${aluno('ALUNO C', '333')}</tr></tbody></table>
  </form></div>`);
  const m = await P.getMembers.call(fake({ Participantes: part }));
  assert.strictEqual(m.teachers.length, 2);
  assert.strictEqual(m.teachers[0].name, 'PROFESSOR UM');
  assert.strictEqual(m.teachers[0].email, 'um@cefetmg.br');
  assert.strictEqual(m.teachers[0].formation, 'MESTRADO');
  assert.strictEqual(m.teachers[0].photoURL, undefined);
  assert.strictEqual(m.students.length, 3);
  assert.deepStrictEqual(m.students.map((s) => s.name), ['ALUNO A', 'ALUNA B', 'ALUNO C']);
  assert.strictEqual(m.students[1].registration, '222');
  assert.ok(m.students[0].photoURL instanceof URL);
  console.log('ok  participantes: 2 docentes e 3 discentes com nome, e-mail, formação e matrícula');

  // ---- Arquivos (botão sem id/key: usa o formulário) ----
  const arq = pagina(`<div id="conteudo"><form id="formAva" action="/sigaa/ava/index.jsf"><input type="hidden" name="formAva" value="formAva">
    <table class="listing"><thead><tr><th>Título</th><th>Descrição</th><th>Tópico de Aula</th><th></th></tr></thead><tbody>
    <tr class="linhaPar"><td>Spring Boot - Parte II</td><td>Objetivo</td><td>Spring Boot – Parte II</td>
      <td><a href="#" onclick="if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('formAva'),{'formAva:j_id_1':'formAva:j_id_1','idArquivo':'555'},'');}return false"><img></a></td></tr>
    <tr class="linhaImpar"><td>JWT - Parte I</td><td></td><td>JWT</td>
      <td><a href="#" onclick="if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('formAva'),{'formAva:j_id_2':'formAva:j_id_2'},'');}return false"><img></a></td></tr>
    </tbody></table></form></div>`);
  const upserts = [];
  const resources = { files: { upsert: (o) => upserts.push(o), keepOnly: () => {}, get instances() { return upserts; } } };
  const arquivos = await P.getFiles.call({ ...fake({ Arquivos: arq }), resources });
  assert.strictEqual(arquivos.length, 2);
  assert.strictEqual(arquivos[0].id, '555');
  assert.ok(arquivos[0].form && arquivos[0].form.postValues['formAva:j_id_1']);
  assert.strictEqual(arquivos[1].id, 'JWT - Parte I|');
  console.log('ok  arquivos: lidos pelo formulário do botão (com e sem idArquivo)');

  // ---- Plano de ensino: tenta "Plano de Curso" ----
  const pedidos = [];
  const fk = { parser, getCourseSubMenu: async (r) => { pedidos.push(r); if (r !== 'Plano de Curso') throw new Error('SIGAA: Course sub menu button not found.'); return pagina('<div id="conteudo"></div>'); } };
  try { await P.getSyllabus.call(fk); } catch (e) { /* o formato da página ainda pode ser diferente */ }
  assert.deepStrictEqual(pedidos.slice(0, 2), ['Plano de Ensino', 'Plano de Curso']);
  console.log('ok  plano de ensino: procura também "Plano de Curso"');
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
