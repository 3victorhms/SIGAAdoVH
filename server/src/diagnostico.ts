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
  await mostrarFormato(conta, undefined, 'atividades', 'linhas que não deram para ler');

  // Telas do menu do portal: calendário, estrutura curricular e declaração (só formato e tamanho).
  await mostrarFormato(conta, 'menu', 'menu', 'itens do menu encontrados');
  await etapa(
    'Calendário acadêmico',
    () => conta.calendario(null),
    (c) =>
      `ano ${c.ano}; ${c.anos.length} anos na lista; ${c.periodos.length} períodos (${c.periodos.map((p) => p.nome).join(' | ')}); etapas: ${
        c.etapas.map((e) => `${e.nome} (${e.eventos.length} datas${e.inicio && e.fim ? ', início e fim' : ''})`).join(' | ') || 'nenhuma'
      }`
  );
  await etapa(
    'Estrutura curricular',
    () => conta.estrutura(),
    ({ estrutura: e, versoes, cursos }) =>
      `código ${e.codigo || '?'}; turno ${e.turno ?? '?'}; ${e.anos.map((a) => `${a.ano}º ano: ${a.disciplinas.length} disciplinas`).join(', ')}; ${versoes.length} versões; ${cursos.length} cursos`
  );
  await etapa(
    'Declaração de vínculo',
    () => conta.declaracao(),
    (d) =>
      `${d.tipo.toUpperCase()}, ${Math.round(d.conteudo.length / 1024)} KB${d.tipo === 'html' ? `; código de verificação ${/c[oó]digo de (verifica|autentica)/i.test(d.conteudo.toString('utf8')) ? 'sim' : 'não encontrado'}` : ''}`
  );

  // Teste para boletins de anos anteriores: o SIGAA lista turmas antigas e mostra as notas delas?
  const todas = conta.turmasDeTodosOsAnos
    ? await etapa(
        'Turmas de todos os anos',
        () => conta.turmasDeTodosOsAnos!(),
        (l) => {
          const porAno = new Map<string, number>();
          for (const t of l) porAno.set(t.periodo, (porAno.get(t.periodo) ?? 0) + 1);
          return `${l.length} turmas: ${[...porAno].map(([p, n]) => `${p || '?'} (${n})`).join(', ') || 'nenhuma'}`;
        }
      )
    : null;
  const atuais = new Set(turmas.map((t) => t.id));
  const antiga = todas?.find((t) => !atuais.has(t.id));
  if (antiga) {
    await etapa(
      `Notas de uma turma antiga (${antiga.periodo})`,
      () => conta.notas(antiga.id),
      (g) => `${g.length} grupos: ${g.map((x) => `${x.nome}${x.valor === null ? '' : '✓'}`).join(' | ')}`
    );
    await etapa(
      `Faltas de uma turma antiga (${antiga.periodo})`,
      () => conta.faltas(antiga.id),
      () => 'lidas'
    );
  }

  console.log('\n3. Cada turma');
  for (const [k, t] of turmas.entries()) {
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
    await mostrarFormato(conta, t.id, 'notas', 'tabela de notas');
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
      (p) =>
        `${p.docentes.length} docentes (com nome: ${p.docentes.filter((d) => d.nome).length}), ${p.discentes.length} discentes (com nome: ${p.discentes.filter((d) => d.nome).length})`
    );
    // O formato dessas páginas é igual em todas as turmas: basta mostrar uma vez.
    if (k === 0) await mostrarFormato(conta, t.id, 'participantes', 'página de participantes');
    await etapa(
      'Plano de curso',
      () => conta.plano(t.id),
      (p) => `metodologia ${sim(p.metodologia)}, avaliação ${sim(p.avaliacao)}, cronograma ${p.cronograma.length}, referências ${p.referencias.length}`
    );
    if (k === 0) await mostrarFormato(conta, t.id, 'plano', 'página do plano de curso');
  }

  if (conta.formatoDoForum) {
    console.log('\n4. Fórum do curso (só o formato: sem mensagens, nomes nem matrículas)');
    await etapa(
      'Fórum do curso e um tópico',
      () => conta.formatoDoForum!(),
      (linhas) => linhas
    );
  }
}

/** Mostra o formato (sem dados pessoais) da última página lida, quando a fonte informa. */
async function mostrarFormato(conta: ContaSigaa, turmaId: string | undefined, chave: string, titulo: string) {
  if (!conta.formatos) return;
  try {
    const linhas = (await conta.formatos(turmaId))[chave] ?? [];
    if (linhas.length === 0) return;
    console.log(`  FORMATO ${titulo}:`);
    for (const linha of linhas) console.log(`          ${linha}`);
  } catch {
    // Só informativo: se não der, segue.
  }
}

main().catch((e) => {
  console.error('Erro inesperado:', (e as Error).message);
  process.exit(1);
});
