import { Fragment, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  entradaDoBimestre,
  formatarNota,
  resumirFaltas,
  separarNotas,
  simular,
  type EntradaBimestre,
  type GrupoNotas,
  type RespostaNotas,
  type Simulacao as ResultadoSimulacao,
  type Turma
} from 'compartilhado';
import { useDados } from '../dados';
import { useAulasDoAnoAcabaram } from '../anoLetivo';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Atualizado, ErroCarregar, Esqueleto, Migalhas } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';

interface Linha {
  turma: Turma;
  grupos: GrupoNotas[] | null;
  entradas: EntradaBimestre[];
  recuperacoes: GrupoNotas[];
  s: ResultadoSimulacao;
  faltas: number | null;
  erro: string | null;
  /** Situação final escrita pelo SIGAA (anos anteriores). */
  final: string | null;
}

export function Boletim() {
  const [busca] = useSearchParams();
  const anoPedido = busca.get('ano');
  const notas = useDados<RespostaNotas>(anoPedido ? `/notas?ano=${encodeURIComponent(anoPedido)}` : '/notas');
  const [aberta, setAberta] = useState<string | null>(null);
  const aulasAcabaram = useAulasDoAnoAcabaram();

  const turmas = notas.dados?.turmasDoAno ?? [];
  // Ano já encerrado: mostra o resultado final, sem simulação.
  // Enquanto carrega, um ano pedido na URL já conta como encerrado (o subtítulo não muda de repente).
  const anterior = notas.dados ? notas.dados.periodo !== notas.dados.periodoAtual : Boolean(anoPedido);
  const porId = new Map((notas.dados?.turmas ?? []).map((t) => [t.turmaId, t]));
  const linhas: Linha[] = turmas.map((turma) => {
    const item = porId.get(turma.id);
    const grupos = item?.notas.ok ? item.notas.dados : null;
    const separadas = grupos ? separarNotas(grupos) : null;
    const entradas = separadas ? separadas.bimestres.map(entradaDoBimestre) : [null, null, null, null];
    return {
      turma,
      grupos,
      entradas,
      recuperacoes: separadas?.recuperacoes ?? [],
      s: simular(entradas),
      faltas: item?.faltas.ok ? item.faltas.dados : null,
      erro: item && !item.notas.ok ? item.notas.erro : null,
      final: item?.situacao ?? null
    };
  });

  // Quem ainda não passou vem primeiro, do mais difícil (maior parte do que resta) ao mais fácil.
  const porNome = (a: Linha, b: Linha) => a.turma.nome.localeCompare(b.turma.nome, 'pt-BR');
  const ordenar = (l: Linha[]) =>
    anterior
      ? [...l].sort(porNome)
      : [
          ...l.filter((x) => x.s.situacao !== 'aprovado').sort((a, b) => dificuldade(b.s) - dificuldade(a.s)),
          ...l.filter((x) => x.s.situacao === 'aprovado').sort(porNome)
        ];
  const grupos: [string, Linha[], string][] = [
    ['Formação geral', ordenar(linhas.filter((l) => l.turma.area === 'geral')), 'var(--laranja-texto)'],
    ['Formação técnica', ordenar(linhas.filter((l) => l.turma.area === 'tecnica')), 'var(--azul-claro)']
  ];

  const aprovadas = linhas.filter((l) => (anterior ? resultadoFinal(l).aprovado : l.s.situacao === 'aprovado')).length;
  const faltas = resumirFaltas(
    linhas.map((l) => l.faltas ?? 0),
    linhas.map((l) => l.turma.cargaHoraria),
    notas.dados?.cargaHorariaEm ?? null,
    anterior ? null : (notas.dados?.faltasOficiais ?? null)
  );
  const pct = (x: number) => `${(x * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  const erro = notas.erro;
  const ano = notas.dados?.periodo ?? anoPedido ?? '';
  const anos = notas.dados?.anos ?? [];

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Boletim', null]
        ]}
      />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Boletim escolar {ano}</h1>
          <p className="subtitulo">
            {anterior ? 'Ano encerrado · resultado final do SIGAA' : 'Ano em andamento · toque numa disciplina para simular as notas que faltam'}
            {notas.dados && (
              <>
                {' · '}
                <Atualizado em={notas.atualizadoEm} carregando={notas.carregando} />
              </>
            )}
          </p>
        </div>
        <div className="nao-imprimir" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="botao secundario so-largo" onClick={() => window.print()}>
            <Icone nome="imprimir" tamanho={18} />
            Imprimir
          </button>
          <button type="button" className="botao secundario" onClick={notas.recarregar} disabled={notas.carregando}>
            <Icone nome="atualizar" tamanho={18} />
            Atualizar
          </button>
        </div>
      </div>

      {anos.length > 1 && (
        <div className="dias anos-boletim nao-imprimir" role="group" aria-label="Ano do boletim" style={{ marginBottom: 16 }}>
          {anos.map((a) => (
            <Link
              key={a}
              to={a === notas.dados?.periodoAtual ? '/boletim' : `/boletim?ano=${encodeURIComponent(a)}`}
              className="chip"
              aria-pressed={a === ano}
              aria-current={a === ano ? 'page' : undefined}
            >
              {a}
              {a === notas.dados?.periodoAtual ? ' · atual' : ''}
            </Link>
          ))}
        </div>
      )}

      {erro && !notas.dados && <ErroCarregar erro={erro} tentarDeNovo={notas.recarregar} />}
      {!notas.dados ? (
        <div className="cartao">
          <p className="apagado pequeno" style={{ marginBottom: 12 }}>
            Buscando as notas de cada disciplina no SIGAA. Pode levar alguns segundos.
          </p>
          <Esqueleto forma="tabela" linhas={8} />
        </div>
      ) : linhas.length === 0 ? (
        <div className="cartao">
          <p className="apagado">
            Nenhuma disciplina neste ano. Boletins mais antigos ficam no{' '}
            <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
              SIGAA original
            </a>
            .
          </p>
        </div>
      ) : (
        <>
          <div className="resumo-boletim">
            <div className="cartao">
              <div className="apagado pequeno">Situação</div>
              <div className="numero-grande">
                {aprovadas} <span className="apagado pequeno">de {linhas.length} aprovadas</span>
              </div>
            </div>
            <div className="cartao">
              <div className="apagado pequeno">Faltas {anterior ? 'no ano' : 'até agora'}</div>
              <div className="numero-grande">
                {faltas.total}{' '}
                {faltas.percentual !== null && (
                  <span className="apagado pequeno">
                    ({pct(faltas.percentual)} das aulas{faltas.oficial ? ' dadas, pelo SIGAA' : ''} · frequência {pct(1 - faltas.percentual)})
                  </span>
                )}
              </div>
              {!anterior && faltas.restantes !== null && faltas.limite !== null && (
                <div
                  className="pequeno"
                  style={{
                    color:
                      aulasAcabaram !== false && faltas.restantes > 0
                        ? 'var(--texto-suave)'
                        : faltas.total / faltas.limite >= 0.8
                          ? 'var(--vermelho-texto)'
                          : faltas.total / faltas.limite >= 0.5
                            ? 'var(--laranja-texto)'
                            : 'var(--texto-suave)'
                  }}
                >
                  {faltas.restantes === 0
                    ? 'Passou do limite de 25%'
                    : aulasAcabaram
                      ? `Ano letivo encerrado, dentro do limite de 25% (${faltas.limite})`
                      : aulasAcabaram === null
                        ? `Limite de 25%: cerca de ${faltas.limite}`
                        : `Ainda pode faltar cerca de ${faltas.restantes} (limite de 25%: ${faltas.limite})`}
                </div>
              )}
            </div>
          </div>

          <section className="cartao compacto">
            <div className="rolagem-x">
              <table className="tabela tabela-boletim">
                <thead>
                  <tr>
                    <th scope="col">Disciplina</th>
                    <th scope="col" className="so-largo">
                      1º
                    </th>
                    <th scope="col" className="so-largo">
                      2º
                    </th>
                    <th scope="col" className="so-largo">
                      3º
                    </th>
                    <th scope="col" className="so-largo">
                      4º
                    </th>
                    <th scope="col" className="so-largo">
                      R1
                    </th>
                    <th scope="col" className="so-largo">
                      R2
                    </th>
                    <th scope="col" className="so-largo">
                      Faltas
                    </th>
                    <th scope="col">Soma</th>
                    <th scope="col" style={{ textAlign: 'left' }}>
                      Situação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {grupos.map(([titulo, lista, cor]) =>
                    lista.length === 0 ? null : (
                      <Fragment key={titulo}>
                        <tr>
                          <th scope="rowgroup" colSpan={10} className="linha-grupo" style={{ color: cor }}>
                            <span className="ponto" style={{ background: cor, marginRight: 8 }} />
                            {titulo}
                          </th>
                        </tr>
                        {lista.map((l) => (
                          <LinhaTurma
                            key={l.turma.id}
                            l={l}
                            anterior={anterior}
                            aberta={aberta === l.turma.id}
                            alternar={() => setAberta(aberta === l.turma.id ? null : l.turma.id)}
                          />
                        ))}
                      </Fragment>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </section>
          <p className="apagado pequeno">R1 e R2: recuperações. “—” indica que ainda não há nota.</p>
        </>
      )}
    </main>
  );
}

/** Para ordenar: quem não consegue mais passar direto vem antes de todos. */
function dificuldade(s: ResultadoSimulacao): number {
  if (s.situacao === 'impossivel' || s.situacao === 'reprovado') return 10;
  return s.aproveitamentoNecessario ?? 0;
}

function textoFalta(s: ResultadoSimulacao): string {
  if (s.situacao === 'reprovado') return `terminou com ${formatarNota(s.garantidos)}`;
  return `faltam ${formatarNota(s.falta)} dos ${formatarNota(s.emAberto)} pontos que restam`;
}

function Situacao({ s }: { s: ResultadoSimulacao }) {
  if (s.situacao === 'aprovado') return <span className="etiqueta verde">Aprovado</span>;
  const grave = s.situacao === 'impossivel' || s.situacao === 'reprovado';
  const fracao = Math.min(1, s.aproveitamentoNecessario ?? 1);
  const cor = grave || fracao >= 0.5 ? 'var(--vermelho-texto)' : fracao >= 0.3 ? 'var(--laranja-texto)' : 'var(--azul)';
  return (
    <span className="situacao-boletim">
      <span className={`etiqueta ${grave ? 'vermelho' : 'laranja'}`}>
        {s.situacao === 'reprovado' ? 'Abaixo da média' : grave ? 'Não dá para passar direto' : 'Ainda não passou'}
      </span>
      <span className="pequeno so-largo" style={{ display: 'block', marginTop: 4, color: 'var(--texto-suave)' }}>
        {textoFalta(s)}
      </span>
      <span className="barra-falta" aria-hidden="true">
        <span style={{ width: `${Math.round(fracao * 100)}%`, background: cor }} />
      </span>
    </span>
  );
}

/** Resultado de um ano encerrado: o que o SIGAA escreveu na coluna "Sit."; sem isso, pela soma. */
function resultadoFinal(l: Linha): { aprovado: boolean; texto: string; grave: boolean } {
  const sit = (l.final ?? '').toUpperCase();
  const soma = l.s.garantidos;
  if (/^APR/.test(sit)) return { aprovado: true, texto: soma < 60 ? 'Aprovado na recuperação' : 'Aprovado', grave: false };
  if (/^REPF|FALTA/.test(sit)) return { aprovado: false, texto: 'Reprovado por falta', grave: true };
  if (/^REP/.test(sit)) return { aprovado: false, texto: 'Reprovado', grave: true };
  if (sit) return { aprovado: false, texto: l.final!, grave: false };
  return soma >= 60 ? { aprovado: true, texto: 'Aprovado', grave: false } : { aprovado: false, texto: 'Abaixo da média', grave: true };
}

function SituacaoFinal({ l }: { l: Linha }) {
  const r = resultadoFinal(l);
  return <span className={`etiqueta ${r.aprovado ? 'verde' : r.grave ? 'vermelho' : 'laranja'}`}>{r.texto}</span>;
}

function Quarto({ e }: { e: EntradaBimestre }) {
  if (e === null || e === undefined) return <span className="apagado">—</span>;
  if (typeof e === 'number') return <>{formatarNota(e)}</>;
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.2 }}>
      {formatarNota(e.obtido)}
      <span className="apagado" style={{ fontSize: 10 }}>
        de {formatarNota(e.lancado)} lançados
      </span>
    </span>
  );
}

function LinhaTurma({ l, anterior, aberta, alternar }: { l: Linha; anterior: boolean; aberta: boolean; alternar: () => void }) {
  const r = (nome: string) => l.recuperacoes.find((x) => x.nome.replace(/\s/g, '').toUpperCase() === nome)?.valor ?? null;
  return (
    <>
      <tr className="clicavel" onClick={alternar}>
        <td>
          <button
            type="button"
            aria-expanded={aberta}
            onClick={(e) => {
              e.stopPropagation();
              alternar();
            }}
            style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
          >
            <span style={{ display: 'block', fontWeight: 600 }}>{l.turma.nome}</span>
            <span className="apagado pequeno">{l.turma.codigo}</span>
          </button>
        </td>
        {[0, 1, 2].map((i) => (
          <td key={i} className="so-largo">
            {typeof l.entradas[i] === 'number' ? formatarNota(l.entradas[i] as number) : <span className="apagado">—</span>}
          </td>
        ))}
        <td className="so-largo">
          <Quarto e={l.entradas[3] ?? null} />
        </td>
        <td className="so-largo">{formatarNota(r('R1'))}</td>
        <td className="so-largo">{formatarNota(r('R2'))}</td>
        <td className="so-largo">{l.faltas ?? '—'}</td>
        <td style={{ fontWeight: 700 }}>{l.erro ? '—' : formatarNota(l.s.garantidos)}</td>
        <td style={{ textAlign: 'left' }}>
          {l.erro ? <span className="apagado pequeno">Sem notas</span> : anterior ? <SituacaoFinal l={l} /> : <Situacao s={l.s} />}
        </td>
      </tr>
      {/* No celular, a explicação vai numa linha inteira embaixo (na coluna estreita ela era cortada). */}
      {!anterior && !l.erro && l.s.situacao !== 'aprovado' && (
        <tr className="so-celular-linha clicavel" onClick={alternar}>
          <td colSpan={10} className="pequeno" style={{ color: 'var(--texto-suave)', paddingTop: 0 }}>
            {textoFalta(l.s)}
          </td>
        </tr>
      )}
      {aberta && (
        <tr>
          <td colSpan={10} style={{ textAlign: 'left', padding: 14, background: 'var(--fundo)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span className="apagado pequeno so-celular">Faltas: {l.faltas ?? '—'}</span>
              {!anterior && (
                <Link to={`/turmas/${l.turma.id}?aba=desempenho`} style={{ marginLeft: 'auto' }}>
                  Abrir turma
                </Link>
              )}
            </div>
            {l.erro ? <p className="aviso">{l.erro}</p> : l.grupos && (anterior ? <Avaliacoes grupos={l.grupos} /> : <Simulacao grupos={l.grupos} detalhes />)}
          </td>
        </tr>
      )}
    </>
  );
}

/** Ano encerrado: lista as avaliações de cada bimestre, sem simulação. */
function Avaliacoes({ grupos }: { grupos: GrupoNotas[] }) {
  const comAvaliacoes = grupos.filter((g) => g.notas.length > 0);
  if (comAvaliacoes.length === 0) return <p className="apagado pequeno">O SIGAA não detalha as avaliações deste ano.</p>;
  return (
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
      {comAvaliacoes.map((g) => (
        <div key={g.nome}>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {g.nome} · {formatarNota(g.valor)}
          </div>
          {g.notas.map((n, i) => (
            <div key={i} className="pequeno" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, color: 'var(--texto-suave)' }}>
              <span>{n.nome}</span>
              <span>
                {formatarNota(n.valor)}
                {n.maximo !== null ? ` / ${formatarNota(n.maximo)}` : ''}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
