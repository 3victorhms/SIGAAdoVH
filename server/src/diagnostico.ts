/**
 * Testa a leitura do SIGAA com uma conta real e mostra só a ESTRUTURA do que foi lido
 * (quantidades, nomes de colunas, se cada campo veio ou não). Notas, faltas, nomes de
 * pessoas e matrículas não aparecem, então o resultado pode ser copiado e enviado.
 *
 *   npm run diagnostico -w server
 */
import readline from 'node:readline';
import { lerHorario } from 'compartilhado';
import { lerConfig } from './config.js';
import { completarCadeia } from './fonte/certificado.js';
import { FonteFicticia } from './fonte/ficticia.js';
import { FonteReal } from './fonte/real.js';
import type { ContaSigaa } from './fonte/tipos.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let ocultar = false;
const escreverOriginal = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput;
(rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = function (this: unknown, s: string) {
  // Enquanto digita a senha, mostra só "•".
  escreverOriginal.call(rl, ocultar && !s.includes('Senha') ? s.replace(/[^\r\n]/g, '•') : s);
};

// Fila de linhas digitadas (funciona também quando a entrada vem de um arquivo ou de um pipe).
const linhas: string[] = [];
const esperando: ((l: string) => void)[] = [];
rl.on('line', (l) => {
  const quem = esperando.shift();
  if (quem) quem(l);
  else linhas.push(l);
});

function perguntar(texto: string, oculto = false): Promise<string> {
  ocultar = oculto;
  process.stdout.write(texto);
  return new Promise((resolve) => {
    const responder = (r: string) => {
      if (oculto && process.stdin.isTTY) process.stdout.write('\n');
      ocultar = false;
      resolve(r.trim());
    };
    const pronta = linhas.shift();
    if (pronta !== undefined) responder(pronta);
    else esperando.push(responder);
  });
}

let falhas = 0;
async function etapa<T>(nome: string, f: () => Promise<T>, resumo: (r: T) => string | string[]): Promise<T | null> {
  const inicio = Date.now();
  try {
    const r = await f();
    const linhas = resumo(r);
    const [primeira, ...resto] = Array.isArray(linhas) ? linhas : [linhas];
    console.log(`  OK    ${nome} (${Date.now() - inicio} ms): ${primeira ?? ''}`);
    for (const l of resto) console.log(`          ${l}`);
    return r;
  } catch (erro) {
    falhas++;
    const e = erro as Error;
    console.log(`  FALHOU ${nome} (${Date.now() - inicio} ms): ${e.message}`);
    const local = e.stack?.split('\n').find((l) => l.includes('sigaa-api-cefet'));
    if (local) console.log(`          em ${local.trim()}`);
    return null;
  }
}

const sim = (v: unknown) => (v === null || v === undefined || v === '' ? 'não' : 'sim');

async function main() {
  const config = lerConfig();
  console.log(`\nDiagnóstico do SIGAA do VH em ${config.urlSigaa}\n`);
  if (!config.ficticio) {
    await etapa(
      'Certificado',
      () => completarCadeia(config.urlSigaa),
      (r) => (r.corrigido ? 'intermediário completado' : 'cadeia completa')
    );
  }

  const usuario = await perguntar('Usuário do SIGAA: ');
  const senha = await perguntar('Senha: ', true);
  rl.close();
  if (!usuario || !senha) return console.log('Usuário e senha são obrigatórios.');

  console.log('\n1. Conta');
  const fonte = config.ficticio ? new FonteFicticia(0) : new FonteReal(config.urlSigaa);
  const conta = await etapa(
    'Login',
    () => fonte.entrar(usuario, senha),
    () => 'entrou'
  );
  if (!conta) return console.log('\nO login não funcionou; o resto foi pulado.');
  await diagnosticar(conta);
  await etapa(
    'Sair',
    () => conta.sair(),
    () => 'saiu'
  );
  console.log(`\n${falhas === 0 ? 'Tudo certo.' : `${falhas} etapa(s) falharam.`} Copie este resultado e envie.\n`);
}

async function diagnosticar(conta: ContaSigaa) {
  await etapa(
    'Aluno',
    () => conta.aluno(),
    (a) => `nome ${sim(a.nome)}, matrícula ${sim(a.matricula)}, curso ${sim(a.curso)}`
  );

  console.log('\n2. Turmas');
  const turmas =
    (await etapa(
      'Turmas do ano',
      () => conta.turmas(),
      (l) => [
        `${l.length} turmas, período ${l[0]?.periodo ?? '?'}`,
        ...l.map(
          (t) =>
            `${t.codigo} · turma ${t.numeroTurma ?? '?'} · CH ${t.cargaHoraria ?? '?'} · área ${t.area} · horário "${t.horarioOriginal}" → ${t.faixas.length} faixa(s)${t.faixas.length === 0 ? ' (NÃO LIDO)' : ''}`
        )
      ]
    )) ?? [];
  const naoLidos = turmas.filter((t) => t.horarioOriginal && lerHorario(t.horarioOriginal).length === 0);
  if (naoLidos.length) console.log(`  ATENÇÃO ${naoLidos.length} horário(s) em formato desconhecido (veja as linhas "NÃO LIDO").`);

  await etapa(
    'Atividades',
    () => conta.atividades(),
    (l) =>
      `${l.length} (${['tarefa', 'avaliacao', 'questionario'].map((t) => `${l.filter((a) => a.tipo === t).length} ${t}`).join(', ')}), ${l.filter((a) => a.concluida).length} concluídas`
  );

  console.log('\n3. Cada turma');
  for (const t of turmas) {
    console.log(`\n  ${t.codigo}`);
    await etapa(
      'Notas',
      () => conta.notas(t.id),
      (grupos) => [
        `${grupos.length} grupos: ${grupos.map((g) => g.nome).join(' | ')}`,
        ...grupos.map(
          (g) =>
            `${g.nome}: nota ${g.valor === null ? 'vazia' : 'preenchida'}; avaliações ${g.notas.length} (${g.notas.map((n) => `${n.nome}${n.valor === null ? '' : '✓'}${n.maximo === null ? '' : '/máx'}`).join(', ')})`
        )
      ]
    );
    await etapa(
      'Frequência',
      () => conta.frequencia(t.id),
      (f) => [
        `${f.dias.length} aulas (${f.dias.filter((d) => d.faltas === null).length} não registradas), total de faltas ${sim(f.totalFaltas)}`,
        `estatísticas: ${f.estatisticas.map((e) => e.rotulo).join(' | ') || 'nenhuma'}`
      ]
    );
    await etapa(
      'Tarefas',
      () => conta.tarefas(t.id),
      (l) =>
        `${l.length}; descrição em ${l.filter((x) => x.descricao).length}; vale nota ${l.filter((x) => x.valeNota).length}; enviadas ${l.filter((x) => x.enviada).length}; corrigidas ${l.filter((x) => x.corrigida).length}; sem informação de envio ${l.filter((x) => x.enviada === null).length}`
    );
    await etapa(
      'Aulas (tópicos)',
      () => conta.topicos(t.id),
      (l) => `${l.length}; anexos ${l.reduce((n, x) => n + x.anexos.length, 0)}`
    );
    await etapa(
      'Notícias',
      () => conta.noticias(t.id),
      (l) => `${l.length}`
    );
    await etapa(
      'Participantes',
      () => conta.participantes(t.id),
      (p) => `${p.docentes.length} docentes (com nome: ${p.docentes.filter((d) => d.nome).length}), ${p.discentes.length} discentes`
    );
    await etapa(
      'Plano de curso',
      () => conta.plano(t.id),
      (p) => `metodologia ${sim(p.metodologia)}, avaliação ${sim(p.avaliacao)}, cronograma ${p.cronograma.length}, referências ${p.referencias.length}`
    );
  }
}

main().catch((e) => {
  console.error('Erro inesperado:', (e as Error).message);
  process.exit(1);
});
