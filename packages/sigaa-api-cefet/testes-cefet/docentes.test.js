const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaCourseStudent } = require(dist + '/courses/sigaa-course-student');

// Formato visto no CEFET-MG: o nome do docente fica comentado no HTML.
const docente = `<tr><td width="72" align="center"><img src="/sigaa/img/no_picture.png" width="60" height="75"></td>
<td valign="top"><img src="/sigaa/img/email.png" title="Enviar mensagem">
<!-- <strong> <a href="/sigaa/perfil" target="_blank" title="Ver perfil">MARIA DA SILVA</a> </strong> --> <br>
Departamento: <em>COORDENACAO DE INFORMATICA - TM</em> <br> Formação: <em>MESTRADO</em> <br>
<!-- Usu&#225;rio: <em>12345678901</em> <br/>--> E-mail: <em>maria@cefetmg.br</em></td></tr>`;
const aluno = `<tr><td><img src="/sigaa/img/no_picture.png"></td><td><strong>JOÃO PEREIRA</strong><br>Matrícula: <em>20240001</em></td></tr>`;
const body = `<fieldset><legend>Docentes</legend><table class="participantes">${docente}</table></fieldset>
<fieldset><legend>Discentes</legend><table class="participantes">${aluno}</table></fieldset>`;
const page = new SigaaPageIFSC({ url: new URL('https://sig.cefetmg.br/sigaa/ava/index.jsf'), body, headers: {}, statusCode: 200, requestOptions: { method: 'POST', headers: {} } });

const curso = Object.assign(Object.create(SigaaCourseStudent.prototype), {
  parser: new SigaaParser(),
  getCourseSubMenu: async () => page
});
curso.getMembers().then((m) => {
  assert.strictEqual(m.teachers.length, 1);
  assert.strictEqual(m.teachers[0].name, 'MARIA DA SILVA');
  assert.strictEqual(m.teachers[0].department, 'COORDENACAO DE INFORMATICA - TM');
  assert.strictEqual(m.teachers[0].email, 'maria@cefetmg.br');
  assert.strictEqual(m.students[0].name, 'JOÃO PEREIRA');
  console.log('ok  participantes: nome do docente lido do comentário do HTML');
}).catch((e) => { console.error(e); process.exit(1); });
