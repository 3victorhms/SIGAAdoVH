const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaLessonParser } = require(dist + '/courses/sigaa-lesson-parser');

const item = `<span id="formAva:j_id_jsp_1_312:14:listaMateriais:3:j_id_jsp_1_364:status"><span id="formAva:j_id_jsp_1_312:14:listaMateriais:3:j_id_jsp_1_364:status.start" style="display: none"><img src="/sigaa/img/indicator.gif"></span><span id="formAva:j_id_jsp_1_312:14:listaMateriais:3:j_id_jsp_1_364:status.stop"></span></span>&nbsp;<img src="/sigaa/img/portal_turma/site_add.png">&nbsp;<span id="formAva:j_id_jsp_1_312:14:listaMateriais:3:j_id_jsp_1_395">&nbsp;<a href="https://api-intercards.onrender.com/swagger-ui/index.html" target="_blank" class="naoImprimir"> Api-InterCards [Nuvem]</a> (Site)&nbsp;</span>&nbsp;&nbsp;<div id="formAva:j_id_jsp_1_312:14:listaMateriais:3:j_id_jsp_1_571" class="descricao-item"></div>`;
const body = `<div id="conteudo"><div class="conteudotopico"><span id="lista"><div class="item">${item}</div></span>
<span id="lista2"><div class="item">Texto solto da aula</div></span></div></div>`;
const page = new SigaaPageIFSC({ url: new URL('https://sig.cefetmg.br/sigaa/ava/index.jsf'), body, headers: {}, statusCode: 200, requestOptions: { method: 'POST', headers: {} } });

const anexos = SigaaLessonParser.prototype.parseAttachmentsFromLesson.call(
  Object.assign(Object.create(SigaaLessonParser.prototype), { parser: new SigaaParser(), resources: {} }), page, page.$('.conteudotopico'));
assert.strictEqual(anexos.length, 2);
assert.strictEqual(anexos[0].type, 'link');
assert.strictEqual(anexos[0].href, 'https://api-intercards.onrender.com/swagger-ui/index.html');
assert.strictEqual(anexos[0].title, 'Api-InterCards [Nuvem]');
assert.strictEqual(anexos[1].type, 'text');
console.log('ok  aulas: link externo reconhecido apesar do ícone de "carregando" ->', anexos[0].title);
