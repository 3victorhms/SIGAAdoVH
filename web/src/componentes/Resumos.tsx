import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  NOME_DIA,
  aulasDoDia,
  diaSigaa,
  entradaDoBimestre,
  estadoDaAula,
  momentoDoCalendario,
  separarNotas,
  simular,
  type Atividade,
  type CalendarioAcademico,
  type RespostaNotas,
  type Secao,
  type Turma
} from 'compartilhado';
import { useDados } from '../dados';
import { Icone, type NomeIcone } from './Icone';
import { dataHora } from './Partes';

/**
 * Cartões da tela inicial: cada um mostra um resumo e leva à tela completa.
 * O do boletim busca as notas de todas as disciplinas (demora alguns segundos), então carrega por último
 * sem segurar os outros.
 */
export function Resumos({ turmas, atividades, agora, ativo }: { turmas: Turma[]; atividades: Secao<Atividade[]> | undefined; agora: Date; ativo: boolean }) {
  return (
    <div className="resumos">
      {ativo && <ResumoHoje turmas={turmas} agora={agora} />}
      <ResumoBoletim />
      <ResumoCalendario agora={agora} />
      {ativo && <ResumoAtividades atividades={atividades} />}
    </div>
  );
}

function Cartao({
  para,
  icone,
  cor,
  titulo,
  numero,
  sufixo,
  linha,
  classe
}: {
  para: string;
  icone: NomeIcone;
  cor: [string, string];
  titulo: string;
  numero: ReactNode;
  sufixo?: string;
  linha: ReactNode;
  classe?: string;
}) {
  return (
    <Destino para={para} className={`atalho resumo ${classe ?? ''}`}>
      <span className="resumo-topo">
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="item-icone" style={{ width: 30, height: 30, background: cor[0], color: cor[1] }}>
            <Icone nome={icone} tamanho={16} />
          </span>
          {titulo}
        </span>
        <Icone nome="direita" tamanho={16} />
      </span>
      <span className="resumo-numero">
        {numero} {sufixo && <span className="resumo-sufixo">{sufixo}</span>}
      </span>
      <span className="resumo-linha">{linha}</span>
    </Destino>
  );
}

/** "#atividades" rola até a lista na mesma tela; o resto abre outra tela. */
function Destino({ para, className, children }: { para: string; className: string; children: ReactNode }) {
  if (para.startsWith('#')) {
    return (
      <a href={para} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link to={para} className={className}>
      {children}
    </Link>
  );
}

function ResumoHoje({ turmas, agora }: { turmas: Turma[]; agora: Date }) {
  const dia = diaSigaa(agora);
  const aulas = dia ? aulasDoDia(turmas, dia) : [];
  const restantes = aulas.filter((a) => estadoDaAula(a.faixa, agora) !== 'concluida');
  const nomes = aulas.map((a) => nomeCurto(a.turma.nome));
  const lista = nomes.length > 3 ? `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}` : nomes.join(', ').replace(/, ([^,]*)$/, ' e $1');
  return (
    <Cartao
      para="/hoje"
      icone="hoje"
      cor={['var(--verde-fundo)', 'var(--verde)']}
      titulo={dia ? `Hoje · ${NOME_DIA[dia]}` : 'Hoje · Domingo'}
      numero={aulas.length}
      sufixo={aulas.length === 1 ? 'aula' : 'aulas'}
      linha={aulas.length === 0 ? 'Sem aulas hoje' : restantes.length === 0 ? `${lista} · já acabaram` : lista}
    />
  );
}

function ResumoBoletim() {
  const { dados, erro } = useDados<RespostaNotas>('/notas');
  if (!dados) {
    return (
      <Cartao
        para="/boletim"
        icone="boletim"
        cor={['var(--azul-fundo)', 'var(--azul-claro)']}
        titulo="Boletim"
        numero={<span className="esqueleto-texto">—</span>}
        linha={erro ? 'Não deu para carregar agora' : 'Buscando as notas no SIGAA…'}
      />
    );
  }
  const linhas = dados.turmasDoAno.map((t) => {
    const item = dados.turmas.find((x) => x.turmaId === t.id);
    const grupos = item?.notas.ok ? item.notas.dados : null;
    const entradas = grupos ? separarNotas(grupos).bimestres.map(entradaDoBimestre) : [null, null, null, null];
    return { turma: t, s: simular(entradas), ok: !!grupos };
  });
  // Ano encerrado (ex.: quem já se formou): vale o resultado final do SIGAA, sem "mais difícil".
  if (dados.periodo !== dados.periodoAtual) {
    const finais = dados.turmas.filter((t) => /^APR/i.test(t.situacao ?? '')).length;
    return (
      <Cartao
        para="/boletim"
        icone="boletim"
        cor={['var(--azul-fundo)', 'var(--azul-claro)']}
        titulo={`Boletim ${dados.periodo}`}
        numero={finais}
        sufixo={`de ${dados.turmas.length} aprovadas`}
        linha="Resultado final · ver todos os anos"
      />
    );
  }
  const aprovadas = linhas.filter((l) => l.s.situacao === 'aprovado').length;
  const pendentes = linhas.filter((l) => l.ok && l.s.situacao !== 'aprovado');
  const dificuldade = (l: (typeof linhas)[number]) =>
    l.s.situacao === 'impossivel' || l.s.situacao === 'reprovado' ? 10 : (l.s.aproveitamentoNecessario ?? 0);
  const maisDificil = pendentes.sort((a, b) => dificuldade(b) - dificuldade(a))[0];
  return (
    <Cartao
      para="/boletim"
      icone="boletim"
      cor={['var(--azul-fundo)', 'var(--azul-claro)']}
      titulo={`Boletim ${dados.periodo}`}
      numero={aprovadas}
      sufixo={`de ${linhas.length} aprovadas`}
      linha={
        maisDificil ? (
          <span style={{ color: 'var(--laranja-texto)' }}>Mais difícil: {nomeCurto(maisDificil.turma.nome)}</span>
        ) : linhas.length ? (
          <span style={{ color: 'var(--verde)' }}>Tudo aprovado</span>
        ) : (
          'Sem disciplinas neste ano'
        )
      }
    />
  );
}

function ResumoCalendario({ agora }: { agora: Date }) {
  const { dados } = useDados<CalendarioAcademico>('/calendario');
  const m = dados ? momentoDoCalendario(dados, agora) : null;
  const emDias = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);
  return (
    <Cartao
      para="/calendario"
      icone="calendario"
      cor={['var(--laranja-fundo)', 'var(--laranja-texto)']}
      titulo="Calendário"
      numero={
        !m ? (
          <span className="esqueleto-texto">—</span>
        ) : m.tipo === 'etapa' ? (
          m.etapa.nome.replace(/^\w/, (c) => c.toUpperCase())
        ) : m.tipo === 'encerrado' ? (
          'Ano encerrado'
        ) : m.tipo === 'fechamento' ? (
          'Fim do ano'
        ) : (
          'Recesso'
        )
      }
      linha={
        !m
          ? 'Calendário acadêmico'
          : m.tipo === 'etapa'
            ? `termina ${emDias(m.diasParaFim)}`
            : m.tipo === 'fechamento'
              ? `Bimestres encerrados · ano letivo termina ${emDias(m.diasParaFim)}`
              : m.tipo === 'encerrado'
                ? 'Até o próximo ano letivo'
                : `${m.proxima.nome} começa ${emDias(m.diasParaInicio)}`
      }
    />
  );
}

/** Só no celular: no computador a lista de atividades já fica ao lado. */
function ResumoAtividades({ atividades }: { atividades: Secao<Atividade[]> | undefined }) {
  const lista = atividades?.ok ? atividades.dados : null;
  const pendentes = (lista ?? []).filter((a) => !a.concluida).sort((a, b) => a.data.localeCompare(b.data));
  return (
    <Cartao
      para="#atividades"
      icone="tarefa"
      cor={['var(--laranja-fundo)', 'var(--laranja-texto)']}
      titulo="Atividades"
      classe="so-celular-flex"
      numero={lista ? pendentes.length : '—'}
      sufixo={pendentes.length === 1 ? 'pendente' : 'pendentes'}
      linha={pendentes[0] ? `Próxima: ${pendentes[0].titulo} · até ${dataHora(pendentes[0].data)}` : lista ? 'Nada pendente' : 'Carregando…'}
    />
  );
}

/** "Língua Estrangeira: Inglês — 3ª série" → "Inglês". */
function nomeCurto(nome: string): string {
  return nome.replace(/\s+—.*$/, '').replace(/^L[íi]ngua Estrangeira:\s*/i, '');
}
