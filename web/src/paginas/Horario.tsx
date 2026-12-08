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
  type Turma
} from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, Migalhas, corDaArea, textoTurma } from '../componentes/Partes';

const DIAS: DiaSigaa[] = [2, 3, 4, 5, 6];

/** Linhas da grade: blocos de duas aulas, como no quadro de horários do campus. */
const LINHAS: { codigos: string[] }[] = [
  { codigos: ['M1', 'M2'] },
  { codigos: ['M3', 'M4'] },
  { codigos: ['M5', 'M6'] },
  { codigos: ['T2', 'T3'] },
  { codigos: ['T4', 'T5'] }
];

export function Horario() {
  const { dados, erro, recarregar } = useDados<RespostaInicio>('/inicio');
  const hoje = diaSigaa(useAgora());
  const turmas = dados?.turmas ?? [];
  const semHorario = turmas.filter((t) => t.faixas.length === 0);
  const linhas = linhasDaGrade(turmas);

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
          <p className="subtitulo">{dados?.turmas[0] ? `Ano letivo ${dados.turmas[0].periodo}` : ' '}</p>
        </div>
        <button type="button" className="botao nao-imprimir so-largo" onClick={() => window.print()}>
          <Icone nome="imprimir" tamanho={18} />
          Imprimir
        </button>
      </div>

      {erro && !dados && <ErroCarregar erro={erro} tentarDeNovo={recarregar} />}
      {!dados ? (
        <Esqueleto linhas={5} altura={60} />
      ) : (
        <>
          {/* Laptop: grade */}
          <section className="cartao so-largo">
            <div className="rolagem-x">
              <div className="grade-semana" role="table" aria-label="Horário da semana">
                <div className="grade-linha" role="row">
                  <span role="columnheader" />
                  {DIAS.map((d) => (
                    <span key={d} role="columnheader" className={`grade-dia ${d === hoje ? 'hoje' : ''}`}>
                      {SIGLA_DIA[d]}
                      {d === hoje && <span className="nao-imprimir"> · hoje</span>}
                    </span>
                  ))}
                </div>
                {linhas.map((linha) => (
                  <div className="grade-linha" role="row" key={linha.codigos.join()}>
                    <span role="rowheader" className="grade-hora">
                      <strong className="numeros">
                        {rotuloHorario({
                          dia: 2,
                          codigos: linha.codigos,
                          inicio: HORARIOS_TIMOTEO[linha.codigos[0]!]?.[0] ?? null,
                          fim: HORARIOS_TIMOTEO[linha.codigos[linha.codigos.length - 1]!]?.[1] ?? null
                        })}
                      </strong>
                      {linha.codigos.length > 1 ? `${linha.codigos[0]}–${linha.codigos[linha.codigos.length - 1]}` : linha.codigos[0]}
                    </span>
                    {DIAS.map((d) => (
                      <span role="cell" className="grade-celula" key={d}>
                        {aulasNaLinha(turmas, d, linha.codigos).map(({ turma, faixa }) => (
                          <Link key={turma.id} to={`/turmas/${turma.id}`} className={`grade-aula ${turma.area}`}>
                            <strong>{turma.nome}</strong>
                            <span className="apagado pequeno">
                              {grupoTexto(turma)}
                              {faixa.codigos.join() !== linha.codigos.join() ? ` · ${rotuloCodigos(faixa)}` : ''}
                            </span>
                          </Link>
                        ))}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div className="legenda">
              <span>
                <span className="ponto" style={{ background: 'var(--azul)' }} />
                Técnica
              </span>
              <span>
                <span className="ponto" style={{ background: 'var(--laranja)', borderRadius: 2 }} />
                Formação geral
              </span>
              <span>Nas técnicas, a turma (01, 02, 03) é o seu grupo: G1/G2 ou T1/T2/T3.</span>
            </div>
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
                            {grupoTexto(turma) && <span className="item-sub">{grupoTexto(turma)}</span>}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>

          {semHorario.length > 0 && <p className="aviso">Sem horário no SIGAA: {semHorario.map((t) => t.nome).join(', ')}.</p>}
        </>
      )}
    </main>
  );
}

function grupoTexto(turma: Turma): string {
  return turma.area === 'tecnica' ? (textoTurma(turma.numeroTurma) ?? '') : '';
}

/** Aulas que caem (ao menos em parte) numa linha da grade. */
function aulasNaLinha(turmas: Turma[], dia: DiaSigaa, codigos: string[]): { turma: Turma; faixa: Faixa }[] {
  return aulasDoDia(turmas, dia).filter(({ faixa }) => faixa.codigos.some((c) => codigos.includes(c)));
}

/** Usa as linhas padrão; se alguma turma tiver um código fora delas (ex.: T1, N1), acrescenta a linha. */
function linhasDaGrade(turmas: Turma[]): { codigos: string[] }[] {
  const cobertos = new Set(LINHAS.flatMap((l) => l.codigos));
  const extras = new Set<string>();
  for (const t of turmas) for (const f of t.faixas) for (const c of f.codigos) if (!cobertos.has(c)) extras.add(c);
  const ordem = ['M', 'T', 'N'];
  const todas = [...LINHAS, ...[...extras].map((c) => ({ codigos: [c] }))];
  return todas.sort((a, b) => {
    const x = a.codigos[0]!;
    const y = b.codigos[0]!;
    return ordem.indexOf(x[0]!) - ordem.indexOf(y[0]!) || Number(x.slice(1)) - Number(y.slice(1));
  });
}
