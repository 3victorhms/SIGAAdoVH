const assert = require('assert');
const dist = process.argv[2];
const { SigaaPageIFSC } = require(dist + '/session/page/sigaa-page-ifsc');
const { SigaaParser } = require(dist + '/helpers/sigaa-parser');
const { SigaaAccountIFSC } = require(dist + '/account/sigaa-account-ifsc');

const portal = (status) => `<html><body><div id="info-usuario"><p><i><small></small></i></p></div>
<div id="perfil-docente"><table>
<tr><td>Matrícula:</td><td>20230000001</td></tr>
<tr><td>Curso:</td><td>TÉCNICO DE NÍVEL MÉDIO EM DESENVOLVIMENTO DE SISTEMAS - 7DSIS (INTEGRADO - MTN) - TIMÓTEO</td></tr>
<tr><td>Nível:</td><td>TÉCNICO INTEGRADO</td></tr>
<tr><td>Status:</td><td>${status}</td></tr>
</table></div></body></html>`;

const bondFactory = { createStudentBond: (registration, program) => ({ type: 'student', registration, program }) };

(async () => {
  for (const [status, esperadoAtivo] of [['ATIVO', true], ['CURSANDO', true], ['ATIVO - FORMANDO', true], ['CONCLUÍDO', false], ['CANCELADO', false]]) {
    const url = new URL('https://sig.cefetmg.br/sigaa/portais/discente/discente.jsf');
    const page = new SigaaPageIFSC({ url, body: portal(status), headers: {}, statusCode: 200, requestOptions: { method: 'GET', headers: {} } });
    const conta = new SigaaAccountIFSC(page, {}, new SigaaParser(), {}, bondFactory);
    const ativos = await conta.getActiveBonds();
    const inativos = await conta.getInactiveBonds();
    assert.strictEqual(ativos.length, esperadoAtivo ? 1 : 0, status);
    assert.strictEqual(inativos.length, esperadoAtivo ? 0 : 1, status);
    console.log(`ok  ${status.padEnd(17)} -> ${esperadoAtivo ? 'ativo' : 'inativo'}`);
  }
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });
