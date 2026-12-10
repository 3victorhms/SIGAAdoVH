import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  NOME_DIA,
  SIGLA_DIA,
  aulasDoDia,
  diaSigaa,
  estadoDaAula,
  resumirFaltas,
  rotuloCodigos,
  rotuloHorario,
  situacaoAgora,
  tirarZero,
  type DiaLetivo,
  type DiaSigaa,
  type RespostaInicio,
  type RespostaNotas,
  type Turma
} from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { useAulasDoAnoAcabaram, useDiaLetivo } from '../anoLetivo';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { Icone } from '../componentes/Icone';
import { ErroCarregar, Esqueleto, Migalhas, corDaArea, dataHora, dataPorExtenso } from '../componentes/Partes';
import { LinkSala } from './Mapa';
import { calcularNovidades, lerFoto, salvarFoto, tirarFoto, type Foto } from '../novidades';
import { atualizarSelo, pedirPermissaoDeAviso, permissaoDeAviso } from '../avisos';

const DIAS_UTEIS: DiaSigaa[] = [2, 3, 4, 5, 6];

export function Hoje() {
  const inicio = useDados<RespostaInicio>('/inicio');
  const notas = useDados<RespostaNotas>('/notas');
  const agora = useAgora();
  const hoje = diaSigaa(agora);
  const [dia, setDia] = useState<DiaSigaa>(hoje && hoje <= 6 ? hoje : 2);
  const [mostrarConcluidas, setMostrarConcluidas] = useState(false);

  const ajustes = useAjustes();
  const turmas = aplicarAjustes(inicio.dados?.turmas ?? [], ajustes, inicio.dados?.horarios);
  const bruta = situacaoAgora(turmas, agora, inicio.dados?.horarios);
  // O horário é o da semana; o calendário diz se há aula de fato (bimestre, recesso, feriado, fim do ano).
  const letivo = useDiaLetivo();
  const diaDeHoje = letivo.hoje;
  const semAulaHoje = diaDeHoje && !diaDeHoje.aula ? diaDeHoje : null;
  // Fora dos bimestres (recesso, antes ou depois do ano), a semana toda está sem aula; num feriado, só hoje.
  const semanaParada = semAulaHoje && semAulaHoje.tipo !== 'feriado' ? semAulaHoje : null;
  const situacao = {
    agora: diaDeHoje?.aula ? bruta.agora : null,
    proxima: bruta.proxima && letivo.em(bruta.proxima.emDias)?.aula ? bruta.proxima : null
  };
  const ehHoje = dia === hoje;
  const aulas = aulasDoDia(turmas, dia).map((a) => ({ ...a, estado: ehHoje ? estadoDaAula(a.faixa, agora) : ('futura' as const) }));
  const concluidas = aulas.filter((a) => a.estado === 'concluida').length;
  const visiveis = mostrarConcluidas ? aulas : aulas.filter((a) => a.estado !== 'concluida');

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Hoje', null]
        ]}
      />
      <div>
        <h1 className="titulo">Hoje</h1>
        <p className="subtitulo">
          {dataPorExtenso(agora)} · {agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>

      {inicio.erro && !inicio.dados && <ErroCarregar erro={inicio.erro} tentarDeNovo={inicio.recarregar} />}

      <div className="colunas">
        <div className="principal">
          {inicio.dados && (situacao.agora || situacao.proxima) && (
            <section className="agora" aria-label="Agora">
              {situacao.agora && (
                <div className="bloco">
                  <p className="rotulo">{situacao.agora.voltaAs ? 'Agora · intervalo' : 'Agora'}</p>
                  <h2 style={{ marginTop: 6, fontSize: 26, letterSpacing: -0.4 }}>
                    <Link to={`/turmas/${situacao.agora.aula.turma.id}`} style={{ color: 'inherit' }}>
                      {situacao.agora.aula.turma.nome}
                    </Link>
                  </h2>
                  <p style={{ marginTop: 6, color: 'var(--texto-suave)' }}>
                    {situacao.agora.voltaAs ? (
                      <>
                        A aula volta às <strong>{tirarZero(situacao.agora.voltaAs)}</strong> e vai até {tirarZero(situacao.agora.aula.faixa.fim ?? '')}
                      </>
                    ) : (
                      <>Até {tirarZero(situacao.agora.aula.faixa.fim ?? '')}</>
                    )}
                  </p>
                  {situacao.agora.aula.faixa.sala && (
                    <p style={{ marginTop: 6 }}>
                      <LinkSala sala={situacao.agora.aula.faixa.sala} aula={situacao.agora.aula.turma.nome} />
                    </p>
                  )}
                </div>
              )}
              {situacao.proxima && (
                <div className="bloco">
                  <p className="rotulo">Próxima aula</p>
                  <p style={{ marginTop: 6, fontSize: 17, fontWeight: 700, lineHeight: 1.3 }}>
                    <Link to={`/turmas/${situacao.proxima.aula.turma.id}`} style={{ color: 'inherit' }}>
                      {situacao.proxima.aula.turma.nome}
                    </Link>
                  </p>
                  <p style={{ marginTop: 4, color: 'var(--texto-suave)' }}>
                    {situacao.proxima.emDias === 0 ? 'Hoje' : situacao.proxima.emDias === 1 ? 'Amanhã' : NOME_DIA[situacao.proxima.aula.faixa.dia]},{' '}
                    {tirarZero(situacao.proxima.aula.faixa.inicio ?? '')}
                  </p>
                  {situacao.proxima.aula.faixa.sala && (
                    <p style={{ marginTop: 4 }}>
                      <LinkSala sala={situacao.proxima.aula.faixa.sala} aula={situacao.proxima.aula.turma.nome} />
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="cartao" aria-labelledby="titulo-aulas">
            <div className="cartao-titulo">
              <h2 id="titulo-aulas">Aulas de {ehHoje ? 'hoje' : NOME_DIA[dia].toLowerCase()}</h2>
              <Link to="/horario" className="link-botao">
                Ver semana completa <Icone nome="direita" tamanho={16} espessura={2} />
              </Link>
            </div>
            {semanaParada ? (
              <SemAulas dia={semanaParada} />
            ) : (
              <>
                <div className="dias" role="group" aria-label="Dia da semana" style={{ marginBottom: 12 }}>
                  {DIAS_UTEIS.map((d) => (
                    <button key={d} type="button" className="chip" aria-pressed={d === dia} onClick={() => setDia(d)}>
                      {SIGLA_DIA[d]}
                      {d === hoje ? <span className="so-largo">&nbsp;· hoje</span> : null}
                    </button>
                  ))}
                </div>

                {!inicio.dados || (ehHoje && diaDeHoje === null) ? (
                  <Esqueleto forma="itens" linhas={3} />
                ) : ehHoje && semAulaHoje ? (
                  <SemAulas dia={semAulaHoje} />
                ) : (
                  <>
                    {concluidas > 0 && (
                      <button type="button" className="recolher" aria-expanded={mostrarConcluidas} onClick={() => setMostrarConcluidas(!mostrarConcluidas)}>
                        <span>
                          {concluidas} {concluidas === 1 ? 'aula concluída' : 'aulas concluídas'} hoje
                        </span>
                        <span style={{ color: 'var(--azul-link)' }}>{mostrarConcluidas ? 'Esconder' : 'Mostrar'}</span>
                      </button>
                    )}
                    <ol className="lista">
                      {visiveis.map(({ turma, faixa, estado }) => (
                        <li key={turma.id + faixa.codigos.join()} className={`aula ${estado === 'agora' ? 'agora-aula' : ''} ${estado}`}>
                          <span className="barra" style={{ background: estado === 'concluida' ? 'var(--borda)' : corDaArea(turma.area) }} />
                          <span className="hora">
                            <strong className="numeros" style={{ display: 'block', fontSize: 14 }}>
                              {rotuloHorario(faixa)}
                            </strong>
                            <span className="apagado pequeno">{rotuloCodigos(faixa)}</span>
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <Link
                              to={`/turmas/${turma.id}`}
                              className="nome"
                              style={{ display: 'block', fontWeight: 700, color: estado === 'concluida' ? 'var(--texto-apagado)' : 'var(--texto)' }}
                            >
                              {turma.nome}
                            </Link>
                            <span className="apagado pequeno">
                              {faixa.sala ? (
                                <>
                                  <LinkSala sala={faixa.sala} aula={turma.nome} />
                                  {faixa.professor ? ` · ${faixa.professor}` : ''}
                                </>
                              ) : (
                                turma.codigo
                              )}
                            </span>
                          </span>
                          {estado === 'agora' && (
                            <span className="etiqueta azul" style={{ alignSelf: 'center' }}>
                              Agora
                            </span>
                          )}
                        </li>
                      ))}
                    </ol>
                    {aulas.length === 0 && <p className="vazio">Sem aulas neste dia.</p>}
                  </>
                )}
              </>
            )}
          </section>
        </div>

        <aside className="lateral">
          <Novidades inicio={inicio.dados} notas={notas.dados} />
          <Frequencia turmas={turmas} notas={notas.dados} carregando={notas.carregando} erro={notas.erro} />
          <Prazos inicio={inicio.dados} />
        </aside>
      </div>
    </main>
  );
}

function Novidades({ inicio, notas }: { inicio?: RespostaInicio; notas?: RespostaNotas }) {
  const matricula = inicio?.aluno.matricula;
  const atividades = inicio?.atividades.ok ? inicio.atividades.dados : undefined;
  const [foto, setFoto] = useState<Foto | null>(null);
  const [lida, setLida] = useState(false);
  const [permissao, setPermissao] = useState(permissaoDeAviso);

  useEffect(() => {
    if (!matricula) return;
    setFoto(lerFoto(matricula));
    setLida(true);
  }, [matricula]);

  // Primeiro acesso neste navegador: guarda o estado atual para comparar nas próximas vezes.
  useEffect(() => {
    if (lida && matricula && notas && atividades && foto === null) {
      const nova = tirarFoto(notas, atividades, null);
      salvarFoto(matricula, nova);
      setFoto(nova);
    }
  }, [lida, matricula, notas, atividades, foto]);

  const lista = useMemo(() => calcularNovidades(foto, notas, atividades, inicio?.turmas ?? []), [foto, notas, atividades, inicio]);

  function marcarVisto() {
    if (!matricula) return;
    const nova = tirarFoto(notas, atividades, foto);
    salvarFoto(matricula, nova);
    setFoto(nova);
    atualizarSelo(0);
  }

  async function ligarAvisos() {
    setPermissao(await pedirPermissaoDeAviso());
  }

  return (
    <section className="cartao compacto" aria-labelledby="titulo-novidades" id="novidades">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 12px 4px' }}>
        <h2 id="titulo-novidades" style={{ fontSize: 18 }}>
          Novidades
        </h2>
        <span className="apagado pequeno">desde seu último acesso</span>
      </div>
      {permissao === 'default' && (
        <div style={{ padding: '0 12px 8px' }}>
          <button type="button" className="botao secundario" onClick={ligarAvisos} style={{ minHeight: 36, fontSize: 13 }}>
            <Icone nome="sino" tamanho={16} /> Avisar no aparelho quando sair nota
          </button>
          <p className="apagado pequeno" style={{ marginTop: 4 }}>
            O aviso sai quando você abre o app: sem a sua senha, ele não consegue olhar o SIGAA fechado.
          </p>
        </div>
      )}
      {!notas || !inicio ? (
        <div style={{ padding: 12 }}>
          <Esqueleto linhas={2} />
        </div>
      ) : lista.length === 0 ? (
        <p className="vazio">Nada novo por enquanto.</p>
      ) : (
        <>
          <ul className="lista">
            {lista.map((n) => (
              <li key={n.chave}>
                <Link to={n.tipo === 'nota' ? '/boletim' : n.turmaId ? `/turmas/${n.turmaId}` : '/'} className="item clicavel">
                  <span
                    className="item-icone"
                    style={
                      n.tipo === 'nota'
                        ? { background: 'var(--verde-fundo)', color: 'var(--verde)' }
                        : { background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }
                    }
                  >
                    <Icone nome={n.tipo === 'nota' ? 'nota' : 'tarefa'} tamanho={18} />
                  </span>
                  <span className="item-corpo">
                    <span className="pequeno" style={{ display: 'block', fontWeight: 700, color: n.tipo === 'nota' ? 'var(--verde)' : 'var(--azul-claro)' }}>
                      {n.tipo === 'nota' ? 'Nota nova' : 'Atividade nova'}
                    </span>
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {n.titulo}
                    </span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {n.detalhe}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div style={{ padding: '8px 12px', borderTop: '1px solid var(--borda)' }}>
            <button type="button" className="botao secundario" onClick={marcarVisto} style={{ minHeight: 36, fontSize: 13 }}>
              Marcar tudo como visto
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function Frequencia({ turmas, notas, carregando, erro }: { turmas: Turma[]; notas?: RespostaNotas; carregando: boolean; erro?: Error }) {
  const aulasAcabaram = useAulasDoAnoAcabaram();
  if (!notas) {
    return (
      <section className="cartao" aria-label="Frequência no ano">
        <h2 style={{ fontSize: 15 }}>Frequência no ano</h2>
        <div style={{ marginTop: 12 }}>{erro && !carregando ? <p className="aviso">{erro.message}</p> : <Esqueleto linhas={2} />}</div>
      </section>
    );
  }
  const porId = new Map(turmas.map((t) => [t.id, t]));
  const comFaltas = notas.turmas.filter((t) => t.faltas.ok);
  const resumo = resumirFaltas(
    comFaltas.map((t) => (t.faltas.ok ? t.faltas.dados : 0)),
    comFaltas.map((t) => porId.get(t.turmaId)?.cargaHoraria ?? null),
    comFaltas.length === notas.turmas.length ? notas.cargaHorariaEm : null,
    notas.faltasOficiais ?? null
  );
  return (
    <section className="cartao" aria-labelledby="titulo-frequencia">
      <h2 id="titulo-frequencia" style={{ fontSize: 15 }}>
        Frequência no ano
      </h2>
      <p style={{ marginTop: 10, fontSize: 28, fontWeight: 700 }}>
        {resumo.total}{' '}
        <span className="apagado" style={{ fontSize: 15, fontWeight: 500 }}>
          faltas em {notas.periodo}
        </span>
      </p>
      {resumo.limite !== null && resumo.percentual !== null ? (
        <>
          <p style={{ marginTop: 4, color: 'var(--texto-suave)' }}>
            {(resumo.percentual * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%{' '}
            {resumo.oficial ? 'das aulas dadas, pelo SIGAA' : 'das aulas do ano'} ·{' '}
            {resumo.restantes === 0
              ? 'passou do limite de 25%'
              : aulasAcabaram
                ? 'ano letivo encerrado'
                : aulasAcabaram === null
                  ? `limite de 25%: cerca de ${resumo.limite}`
                  : `ainda pode faltar cerca de ${resumo.restantes}`}
          </p>
          <div className="medidor" aria-hidden="true">
            <span
              className="cheio"
              style={{
                width: `${Math.min(100, (resumo.total / resumo.limite) * 100)}%`,
                background: resumo.total / resumo.limite > 0.8 ? 'var(--vermelho)' : undefined
              }}
            />
            <span className="limite" />
          </div>
        </>
      ) : (
        <p className="apagado pequeno" style={{ marginTop: 4 }}>
          Somando todas as disciplinas. O limite é 25% do total de aulas do ano.
        </p>
      )}
      {comFaltas.length < notas.turmas.length && (
        <p className="aviso" style={{ marginTop: 10 }}>
          Não deu para ler as faltas de {notas.turmas.length - comFaltas.length} turma(s); o total pode estar menor.
        </p>
      )}
    </section>
  );
}

function Prazos({ inicio }: { inicio?: RespostaInicio }) {
  const semana = Date.now() + 7 * 24 * 3600_000;
  const lista = inicio?.atividades.ok
    ? inicio.atividades.dados.filter((a) => !a.concluida && new Date(a.data).getTime() <= semana).sort((a, b) => a.data.localeCompare(b.data))
    : [];
  return (
    <section className="cartao" aria-labelledby="titulo-prazos">
      <h2 id="titulo-prazos" style={{ fontSize: 15, marginBottom: 6 }}>
        Próximos prazos
      </h2>
      {!inicio ? (
        <Esqueleto linhas={1} />
      ) : lista.length === 0 ? (
        <p className="apagado">Nenhuma entrega nos próximos 7 dias.</p>
      ) : (
        <ul className="lista">
          {lista.map((a) => (
            <li key={a.titulo + a.data} style={{ padding: '6px 0' }}>
              <strong style={{ display: 'block' }}>{a.titulo}</strong>
              <span className="apagado pequeno">
                {a.turmaNome} · até {dataHora(a.data)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Dia (ou semana) sem aula pelo calendário: diz por quê e quando volta, em vez do horário da semana. */
function SemAulas({ dia }: { dia: Extract<DiaLetivo, { aula: false }> }) {
  return (
    <div className="sem-aulas">
      <p className="sem-aulas-titulo">{dia.tipo === 'fim' ? 'Sem aulas: o ano acabou' : dia.tipo === 'feriado' ? 'Sem aula hoje' : 'Sem aulas por enquanto'}</p>
      <p>{dia.motivo}</p>
      {dia.volta && <p>As aulas voltam em {dataCurtaIso(dia.volta)}.</p>}
      <p className="pequeno apagado">
        Pelo calendário acadêmico do SIGAA. O horário da semana continua em <Link to="/horario">Horário</Link>.
      </p>
    </div>
  );
}

const dataCurtaIso = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
