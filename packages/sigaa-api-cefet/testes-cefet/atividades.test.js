const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaStudentBond } = require(dist + '/bonds/sigaa-student-bond');

const parser = new SigaaParser();

// O parser aceita qualquer quantidade de datas em parseAllDates e continua estrito em parseDates.
assert.strictEqual(parser.parseAllDates('01/12/2026 00:00 a 10/12/2026 23:59').length, 2);
assert.throws(() => parser.parseDates('01/12/2026 00:00 a 10/12/2026 23:59', 1));

const linha = (data, info) => `<tr><td><img src="/sigaa/img/prova_mes.png"></td><td>${data}</td><td><small>${info}</small></td></tr>`;
const body = `<div id="avaliacao-portal"><table><tbody>
${linha('10/12/2026 18:00', 'BANCO DE DADOS<br/>Avaliação: Prova final')}
${linha('01/12/2026 00:00 a 15/12/2026 23:59', 'PROGRAMAÇÃO<br/>Avaliação: Trabalho')}
${linha('(sem data)', 'QUÍMICA<br/>Avaliação: Seminário')}
<tr><td colspan="3">Não há mais atividades</td></tr>
</tbody></table></div>`;
const page = new SigaaPageIFSC({ url: new URL('https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf'), body, headers: {}, statusCode: 200, requestOptions: { method: 'GET', headers: {} } });

const vinculo = Object.assign(Object.create(SigaaStudentBond.prototype), {
  http: { get: async () => page },
  parser,
  activityFactory: { createActivityExam: (dados) => ({ tipo: 'prova', ...dados }) }
});

vinculo.getActivities().then((lista) => {
  assert.strictEqual(lista.length, 2);
  assert.strictEqual(lista[1].date.getDate(), 15, 'com período, vale a última data');
  assert.strictEqual(vinculo.activitiesSkipped.length, 1, 'linha sem data é pulada, não derruba a lista');
  assert.ok(!/QU/.test(vinculo.activitiesSkipped[0]), 'o registro da linha pulada não leva texto');
  console.log('ok  atividades: período usa a última data; linha diferente é pulada sem derrubar a lista');
  console.log('    formato registrado: ' + vinculo.activitiesSkipped[0]);
}).catch((e) => { console.error(e); process.exit(1); });
