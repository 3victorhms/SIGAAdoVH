import { Fragment, useState } from 'react';
import { Link } from 'react-router';
import {
  HORARIOS_TIMOTEO,
  NOME_DIA,
  SIGLA_DIA,
  aulasDoDia,
  diaSigaa,
  rotuloCodigos,
  rotuloHorario,
  type DiaSigaa,
  type Faixa,
  type RespostaInicio,
  type TabelaHorarios,
  type Turma
} from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { Icone } from '../componentes/Icone';
import { PorNaAgenda } from '../componentes/PorNaAgenda';
import { CompartilharHorario } from '../componentes/CompartilharHorario';
import { ErroCarregar, Esqueleto, Migalhas, corDaArea, grupoDaTurma } from '../componentes/Partes';

const DIAS: DiaSigaa[] = [2, 3, 4, 5, 6];

/** Sem o quadro do campus: em cada turno que o aluno usa, mostra pelo menos estes horários. */
const TURNOS: Record<string, [number, number]> = { M: [1, 6], T: [2, 5], N: [1, 5] };
const ALTURA_AULA = 56;
const ALTURA_PAUSA = 24;

export function Horario() {
  const { dados, erro, recarregar } = useDados<RespostaInicio>('/inicio');
  const hoje = diaSigaa(useAgora());
  const ajustes = useAjustes();
  const turmas = aplicarAjustes(dados?.turmas ?? [], ajustes, dados?.horarios);
  const semHorario = turmas.filter((t) => t.faixas.length === 0);
  const tabela = dados?.horarios ?? HORARIOS_TIMOTEO;
  const grade = montarGrade(turmas, tabela, dados?.grade ?? null);
  const quadro = turmas.find((t) => t.fonteHorario === 'campus')?.quadro;
  const [agenda, setAgenda] = useState(false);
  const [compartilhar, setCompartilhar] = useState(false);

  return (
    <main className="pagina pagina-horario">
      {/* A grade cabe melhor na folha deitada; vale só enquanto esta tela está aberta. */}
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      <div className="nao-imprimir">
        <Migalhas
          itens={[
            ['Início', '/'],
            ['Hoje', '/hoje'],
            ['Horário', null]
          ]}
        />
      </div>
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Horário da semana</h1>
          <p className="subtitulo">
            {dados?.turmas[0] ? `Ano letivo ${dados.turmas[0].periodo}` : ' '}
            {quadro && ` · horário do quadro do campus, turma ${quadro}`}
          </p>
        </div>
        <div className="nao-imprimir" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="botao secundario" onClick={() => setAgenda(true)} disabled={!dados}>
            <Icone nome="agenda" tamanho={18} />
            Pôr na agenda
          </button>
          <button type="button" className="botao secundario" onClick={() => setCompartilhar(true)} disabled={!dados}>
            <Icone nome="compartilhar" tamanho={18} />
            Compartilhar
          </button>
          <button type="button" className="botao so-largo" onClick={() => window.print()}>
            <Icone nome="imprimir" tamanho={18} />
            Imprimir
          </button>
        </div>
      </div>
      {agenda && <PorNaAgenda aoFechar={() => setAgenda(false)} />}
      {compartilhar && dados && (
        <CompartilharHorario
          dados={{
            linhas: grade.linhas,
            cartoes: grade.cartoes,
            tabela,
            subtitulo: [dados.turmas[0] ? `Ano letivo ${dados.turmas[0].periodo}` : null, quadro ? `turma ${quadro}` : null].filter(Boolean).join(' · ')
          }}
          aoFechar={() => setCompartilhar(false)}
        />
      )}

      {erro && !dados && <ErroCarregar erro={erro} tentarDeNovo={recarregar} />}
      {!dados ? (
        <Esqueleto forma="itens" linhas={6} />
      ) : (
        <>
          {/* Laptop: grade */}
          <section className="cartao so-largo">
            <div className="rolagem-x">
              <div
                className="grade-semana"
                role="table"
                aria-label="Horário da semana"
                style={{ gridTemplateRows: `auto ${grade.linhas.map((l) => (l.tipo === 'aula' ? `${ALTURA_AULA}px` : `${ALTURA_PAUSA}px`)).join(' ')}` }}
              >
                <span role="columnheader" style={{ gridRow: 1, gridColumn: 1 }} />
                {DIAS.map((d, i) => (
                  <span key={d} role="columnheader" className={`grade-dia ${d === hoje ? 'hoje' : ''}`} style={{ gridRow: 1, gridColumn: i + 2 }}>
                    {SIGLA_DIA[d]}
                    {d === hoje && <span className="nao-imprimir"> · hoje</span>}
                  </span>
                ))}
                {grade.linhas.map((linha, i) =>
                  linha.tipo === 'pausa' ? (
                    <span key={`p${i}`} className="grade-pausa" style={{ gridRow: i + 2, gridColumn: '1 / -1' }}>
                      <span>{linha.texto}</span>
                    </span>
                  ) : (
                    <Fragment key={linha.codigo}>
                      <span role="rowheader" className="grade-hora" style={{ gridRow: i + 2, gridColumn: 1 }}>
                        <strong className="numeros">{tabela[linha.codigo]?.map((h) => h.replace(/^0/, '')).join('–') ?? linha.codigo}</strong>
                        {linha.codigo}
                      </span>
                      {DIAS.map((d, j) => (
                        <span key={d} className="grade-vazio" style={{ gridRow: i + 2, gridColumn: j + 2 }} aria-hidden="true" />
                      ))}
                    </Fragment>
                  )
                )}
                {grade.cartoes.map(({ turma, faixa, coluna, linhaInicio, linhaFim, faixaLado, lados }) => {
                  const curta = faixa.codigos.length === 1;
                  const extra = [faixa.sala, grupoTexto(turma)].filter(Boolean).join(' · ');
                  return (
                    <Link
                      key={turma.id + faixa.dia + faixa.codigos.join()}
                      to={`/turmas/${turma.id}`}
                      role="cell"
                      className={`grade-aula ${turma.area} ${curta ? 'curta' : ''}`}
                      title={`${turma.nome} · ${rotuloHorario(faixa)}${faixa.sala ? ` · ${faixa.sala}` : ''}${faixa.professor ? ` · ${faixa.professor}` : ''}`}
                      style={{
                        gridRow: `${linhaInicio + 2} / ${linhaFim + 3}`,
                        gridColumn: coluna + 2,
                        width: lados > 1 ? `calc(${100 / lados}% - ${((lados - 1) * 4) / lados}px)` : undefined,
                        marginLeft: lados > 1 ? `calc(${(100 / lados) * faixaLado}% + ${(faixaLado * 4) / lados}px)` : undefined
                      }}
                    >
                      <strong>{turma.nome}</strong>
                      {extra && <span className="apagado pequeno">{extra}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
            <LegendaHorario />
          </section>

          {/* Celular: dias empilhados */}
          <div className="so-celular">
            {DIAS.map((d) => {
              const aulas = aulasDoDia(turmas, d);
              return (
                <section key={d} style={{ marginBottom: 20 }}>
                  <h2 style={{ fontSize: 17, margin: '0 4px 8px', color: d === hoje ? 'var(--azul-claro)' : undefined }}>
                    {NOME_DIA[d]}
                    {d === hoje ? ' · hoje' : ''}
                  </h2>
                  <div className="cartao compacto">
                    {aulas.length === 0 ? (
                      <p className="vazio">Sem aulas.</p>
                    ) : (
                      aulas.map(({ turma, faixa }) => (
                        <Link key={turma.id + faixa.codigos.join()} to={`/turmas/${turma.id}`} className="item clicavel">
                          <span className="barra" style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: corDaArea(turma.area) }} />
                          <span className="item-corpo">
                            <span className="apagado pequeno numeros" style={{ display: 'block' }}>
                              {rotuloHorario(faixa)} · {rotuloCodigos(faixa)}
                            </span>
                            <span className="item-titulo" style={{ display: 'block' }}>
                              {turma.nome}
                            </span>
                            {(faixa.sala || grupoTexto(turma)) && (
                              <span className="item-sub">{[faixa.sala, grupoTexto(turma)].filter(Boolean).join(' · ')}</span>
                            )}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
            <LegendaHorario />
          </div>

          {semHorario.length > 0 && <p className="aviso">Sem horário no SIGAA: {semHorario.map((t) => t.nome).join(', ')}.</p>}
        </>
      )}
    </main>
  );
}

function grupoTexto(turma: Turma): string {
  return grupoDaTurma(turma) ?? '';
}

export type LinhaGrade = { tipo: 'aula'; codigo: string } | { tipo: 'pausa'; texto: string };
export interface Cartao {
  turma: Turma;
  faixa: Faixa;
  coluna: number;
  linhaInicio: number;
  linhaFim: number;
  /** Quando duas aulas caem no mesmo horário, ficam lado a lado. */
  faixaLado: number;
  lados: number;
}

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

/**
 * Uma linha por horário (M1, M2…): aula de um horário só ocupa uma linha e a geminada, duas.
 * As linhas são as da página do aluno no quadro do campus; sem ele, os turnos que o aluno usa.
 * Entre horários com folga aparece uma linha de intervalo (ou de almoço, entre manhã e tarde).
 */
function montarGrade(turmas: Turma[], tabela: TabelaHorarios, doQuadro: string[] | null): { linhas: LinhaGrade[]; cartoes: Cartao[] } {
  const ordem = ['M', 'T', 'N'];
  const usados = new Set<string>(doQuadro ?? []);
  for (const t of turmas) for (const f of t.faixas) for (const c of f.codigos) usados.add(c);
  if (!doQuadro) {
    for (const turno of new Set([...usados].map((c) => c[0]!))) {
      const numeros = [...usados].filter((c) => c[0] === turno).map((c) => Number(c.slice(1)));
      const [de, ate] = TURNOS[turno] ?? [Math.min(...numeros), Math.max(...numeros)];
      for (let n = Math.min(de, ...numeros); n <= Math.max(ate, ...numeros); n++) usados.add(`${turno}${n}`);
    }
  }
  const codigos = [...usados].sort((x, y) => ordem.indexOf(x[0]!) - ordem.indexOf(y[0]!) || Number(x.slice(1)) - Number(y.slice(1)));

  const linhas: LinhaGrade[] = [];
  const indice = new Map<string, number>();
  codigos.forEach((codigo, i) => {
    const anterior = codigos[i - 1];
    const fim = anterior ? tabela[anterior]?.[1] : undefined;
    const inicio = tabela[codigo]?.[0];
    if (anterior && fim && inicio && minutos(inicio) > minutos(fim)) {
      const folga = minutos(inicio) - minutos(fim);
      const sem0 = (h: string) => h.replace(/^0/, '');
      const texto =
        anterior[0] === 'M' && codigo[0] === 'T'
          ? `Almoço · ${sem0(fim)}–${sem0(inicio)}`
          : anterior[0] !== codigo[0]
            ? `Intervalo · ${sem0(fim)}–${sem0(inicio)}`
            : `Intervalo · ${folga} min`;
      linhas.push({ tipo: 'pausa', texto });
    }
    indice.set(codigo, linhas.length);
    linhas.push({ tipo: 'aula', codigo });
  });

  const cartoes: Cartao[] = [];
  DIAS.forEach((dia, coluna) => {
    const doDia = aulasDoDia(turmas, dia)
      .map(({ turma, faixa }) => ({
        turma,
        faixa,
        coluna,
        linhaInicio: indice.get(faixa.codigos[0]!) ?? 0,
        linhaFim: indice.get(faixa.codigos[faixa.codigos.length - 1]!) ?? 0,
        faixaLado: 0,
        lados: 1
      }))
      .sort((a, b) => a.linhaInicio - b.linhaInicio);
    // Aulas que se sobrepõem (ex.: o SIGAA e o quadro discordam) dividem a largura.
    for (const c of doDia) {
      const juntas = doDia.filter((o) => o.linhaInicio <= c.linhaFim && o.linhaFim >= c.linhaInicio);
      c.lados = Math.max(c.lados, juntas.length);
      c.faixaLado = juntas.indexOf(c);
    }
    cartoes.push(...doDia);
  });
  return { linhas, cartoes };
}

function LegendaHorario() {
  return (
    <div className="legenda">
      <span>
        <span className="ponto" style={{ background: 'var(--azul)' }} />
        Técnica
      </span>
      <span>
        <span className="ponto" style={{ background: 'var(--laranja)', borderRadius: 2 }} />
        Formação geral
      </span>
      <span>Nas técnicas, “Grupo 2” é a divisão da turma que o SIGAA chama de “Turma 02”.</span>
    </div>
  );
}
