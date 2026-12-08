const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaStudentBond } = require(dist + '/bonds/sigaa-student-bond');

const onclickCefet = (id) => `var a=function(){return prevenirDuploClique();};var b=function(){if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('form_acessarTurmaVirtual'),{'form_acessarTurmaVirtual:turmaVirtual':'form_acessarTurmaVirtual:turmaVirtual','frontEndIdTurma':'F${id}','idTurma':'${id}'},'');}return false};return (a()==false) ? false : b();`;
const onclickAntigo = `if(typeof jsfcljs == 'function'){jsfcljs(document.getElementById('form_acessarTurmaVirtual'),{'form_acessarTurmaVirtual:turmaVirtual':'form_acessarTurmaVirtual:turmaVirtual','idTurma':'777'},'');}return false`;

const linha = (nome, turma, horario, onclick) => `<tr><td>${nome}</td><td>${turma}</td><td>80h</td><td>${horario}</td>
  <td><script>function dpf(f) {var adp = f.adp;if (adp != null) {}}</script><form id="form_acessarTurmaVirtual" action="/sigaa/portais/discente/turmas.jsf" method="post"><input type="hidden" name="form_acessarTurmaVirtual" value="form_acessarTurmaVirtual"><input type="hidden" name="javax.faces.ViewState" value="j_id9"><a href="#" onclick="${onclick.replace(/"/g, '&quot;')}">Acessar</a></form></td></tr>`;

const html = `<html><body><table class="listagem">
<caption>Todas as Turmas Virtuais (3)</caption>
<thead><tr><th>Disciplina</th><th>Turma</th><th>CH Total</th><th>Horário</th><th></th></tr></thead>
<tbody>
<tr><td class="periodo" colspan="5">2025</td></tr>
${linha('7FG.100 - QUÍMICA - 2ª SÉRIE', '01', '2M12', onclickCefet('100'))}
<tr><td class="periodo" colspan="5">2026</td></tr>
${linha('7DSIS.008 - DESENVOLVIMENTO BASEADO EM FRAMEWORKS', '02', '4M56 (23/02/2026 - 13/06/2026)', onclickCefet('208'))}
${linha('7DSIS.011 - EMPREENDEDORISMO', '01', '2T12', onclickCefet('211'))}
</tbody></table></body></html>`;

const url = new URL('https://sig.cefetmg.br/sigaa/portais/discente/turmas.jsf');
const page = new SigaaPageIFSC({ url, body: html, headers: {}, statusCode: 200, requestOptions: { method: 'GET', headers: {} } });

(async () => {
  // 1. onclick no formato do CEFET
  const f = page.parseJSFCLJS(onclickCefet('208'));
  assert.strictEqual(f.postValues.idTurma, '208');
  assert.strictEqual(f.postValues['javax.faces.ViewState'], 'j_id9');
  assert.strictEqual(f.action.href, 'https://sig.cefetmg.br/sigaa/portais/discente/turmas.jsf');
  // 2. formato antigo continua funcionando
  assert.strictEqual(page.parseJSFCLJS(onclickAntigo).postValues.idTurma, '777');
  console.log('ok  onclick (formato CEFET e formato antigo)');

  // 3. tabela com <th> no cabeçalho
  const http = { get: async () => page };
  const courseFactory = { createCourseStudent: (d) => d };
  const bond = new SigaaStudentBond(http, new SigaaParser(), courseFactory, {}, 'CURSO', '123', null);
  const atuais = await bond.getCourses();
  assert.deepStrictEqual(atuais.map((c) => c.id), ['208', '211']);
  assert.strictEqual(atuais[0].code, '7DSIS.008');
  assert.strictEqual(atuais[0].title, 'DESENVOLVIMENTO BASEADO EM FRAMEWORKS');
  assert.strictEqual(atuais[0].period, '2026');
  assert.strictEqual(atuais[0].classNumber, '02');
  assert.strictEqual(atuais[0].workload, 80);
  assert.strictEqual(atuais[1].classNumber, '01');
  const todas = await bond.getCourses(true);
  assert.strictEqual(todas.length, 3);
  console.log('ok  tabela de turmas: período atual =', atuais.map((c) => c.code).join(', '), '| todas =', todas.length);
})().catch((e) => { console.error('FALHOU', e); process.exit(1); });
