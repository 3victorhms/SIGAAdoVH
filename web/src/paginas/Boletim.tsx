import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import {
  entradaDoBimestre,
  formatarNota,
  resumirFaltas,
  separarNotas,
  simular,
  type EntradaBimestre,
  type GrupoNotas,
  type RespostaInicio,
  type RespostaNotas,
  type Simulacao as ResultadoSimulacao,
  type Turma
} from 'compartilhado';
import { useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { ErroCarregar, Esqueleto, Migalhas } from '../componentes/Partes';
import { Simulacao } from '../componentes/Simulacao';

interface Linha {
  turma: Turma;
  grupos: GrupoNotas[] | null;
  entradas: EntradaBimestre[];
  recuperacoes: GrupoNotas[];
  s: ResultadoSimulacao;
  faltas: number | null;
  erro: string | null;
}

export function Boletim() {
  const inicio = useDados<RespostaInicio>('/inicio');
  const notas = useDados<RespostaNotas>('/notas');
  const [aberta, setAberta] = useState<string | null>(null);

  const turmas = inicio.dados?.turmas ?? [];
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
      erro: item && !item.notas.ok ? item.notas.erro : null
    };
  });

  // Quem ainda não passou vem primeiro, do mais difícil (maior parte do que resta) ao mais fácil.
  const ordenar = (l: Linha[]) => [
    ...l.filter((x) => x.s.situacao !== 'aprovado').sort((a, b) => dificuldade(b.s) - dificuldade(a.s)),
    ...l.filter((x) => x.s.situacao === 'aprovado').sort((a, b) => a.turma.nome.localeCompare(b.turma.nome, 'pt-BR'))
  ];
  const grupos: [string, Linha[], string][] = [
    ['Formação geral', ordenar(linhas.filter((l) => l.turma.area === 'geral')), 'var(--laranja-texto)'],
    ['Formação técnica', ordenar(linhas.filter((l) => l.turma.area === 'tecnica')), 'var(--azul-claro)']
  ];

  const aprovadas = linhas.filter((l) => l.s.situacao === 'aprovado').length;
  const maisDificil = [...linhas].filter((l) => !l.erro && l.s.situacao !== 'aprovado').sort((a, b) => dificuldade(b.s) - dificuldade(a.s))[0];
  const faltas = resumirFaltas(
    linhas.map((l) => l.faltas ?? 0),
    linhas.map((l) => l.turma.cargaHoraria),
    notas.dados?.cargaHorariaEm ?? null
  );
  const erro = inicio.erro ?? notas.erro;
  const ano = notas.dados?.periodo ?? turmas[0]?.periodo ?? '';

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
          <p className="subtitulo">Ano em andamento · toque numa disciplina para simular as notas que faltam</p>
        </div>
        <div className="nao-imprimir" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a className="botao secundario" href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
            Anos anteriores
          </a>
          <button type="button" className="botao secundario" onClick={() => window.print()}>
            <Icone nome="imprimir" tamanho={18} />
            Imprimir
          </button>
          <button type="button" className="botao secundario" onClick={notas.recarregar} disabled={notas.carregando} aria-label="Atualizar">
            <Icone nome="atualizar" tamanho={18} />
          </button>
        </div>
      </div>

      {erro && !notas.dados && <ErroCarregar erro={erro} tentarDeNovo={notas.recarregar} />}
      {!notas.dados || !inicio.dados ? (
        <div className="cartao">
          <p className="apagado pequeno" style={{ marginBottom: 12 }}>
            Buscando as notas de cada disciplina no SIGAA. Pode levar alguns segundos.
          </p>
          <Esqueleto linhas={6} altura={28} />
        </div>
      ) : linhas.length === 0 ? (
        <div className="cartao">
          <p className="apagado">
            Nenhuma disciplina no ano atual. Boletins de anos anteriores ficam no{' '}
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
              <div className="apagado pequeno">Frequência até agora</div>
              <div className="numero-grande">
                {faltas.percentual !== null ? `${((1 - faltas.percentual) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—'}
              </div>
            </div>
            <div className="cartao">
              <div className="apagado pequeno">Total de faltas</div>
              <div className="numero-grande">
                {faltas.total}{' '}
                {faltas.percentual !== null && (
                  <span className="apagado pequeno">({(faltas.percentual * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% das aulas)</span>
                )}
              </div>
            </div>
            <div className="cartao">
              <div className="apagado pequeno">Mais difícil de passar</div>
              {maisDificil ? (
                <>
                  <div className="numero-grande" style={{ color: 'var(--laranja-texto)', fontSize: 20 }}>
                    {maisDificil.turma.nome}
                  </div>
                  <div className="pequeno" style={{ color: 'var(--texto-suave)' }}>
                    {textoFalta(maisDificil.s)}
                  </div>
                </>
              ) : (
                <div className="numero-grande" style={{ color: 'var(--verde)' }}>
                  Nenhuma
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
    <span style={{ display: 'block', minWidth: 190 }}>
      <span className={`etiqueta ${grave ? 'vermelho' : 'laranja'}`}>
        {s.situacao === 'reprovado' ? 'Abaixo da média' : grave ? 'Não dá para passar direto' : 'Ainda não passou'}
      </span>
      <span className="pequeno" style={{ display: 'block', marginTop: 4, color: 'var(--texto-suave)' }}>
        {textoFalta(s)}
      </span>
      <span className="barra-falta" aria-hidden="true">
        <span style={{ width: `${Math.round(fracao * 100)}%`, background: cor }} />
      </span>
    </span>
  );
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

function LinhaTurma({ l, aberta, alternar }: { l: Linha; aberta: boolean; alternar: () => void }) {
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
        <td style={{ textAlign: 'left' }}>{l.erro ? <span className="apagado pequeno">Sem notas</span> : <Situacao s={l.s} />}</td>
      </tr>
      {aberta && (
        <tr>
          <td colSpan={10} style={{ textAlign: 'left', padding: 14, background: 'var(--fundo)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <span className="apagado pequeno so-celular">Faltas: {l.faltas ?? '—'}</span>
              <Link to={`/turmas/${l.turma.id}?aba=desempenho`} style={{ marginLeft: 'auto' }}>
                Abrir turma
              </Link>
            </div>
            {l.erro ? <p className="aviso">{l.erro}</p> : l.grupos && <Simulacao grupos={l.grupos} detalhes />}
          </td>
        </tr>
      )}
    </>
  );
}
