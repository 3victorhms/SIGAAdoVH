import { Link } from 'react-router';
import { NOME_DIA, SIGLA_DIA, rotuloHorario, situacaoAgora, type Atividade, type RespostaInicio, type Turma } from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { fraseDoMomento, useDiaLetivo, useMomentoDoAno } from '../anoLetivo';
import { AlertaFaltas } from '../componentes/AlertaFaltas';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Atualizado, ErroCarregar, Esqueleto, EtiquetaArea, MostrarSecao, dataHora, dataPorExtenso, grupoDaTurma } from '../componentes/Partes';

export function Inicio() {
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<RespostaInicio>('/inicio');
  const agora = useAgora();

  const data = dataPorExtenso(agora);
  const ajustes = useAjustes();
  const turmas = aplicarAjustes(dados?.turmas ?? [], ajustes, dados?.horarios);
  const situacao = dados ? situacaoAgora(turmas, agora, dados.horarios) : null;
  // Hoje, Boletim e Calendário já estão nas abas e no menu: aqui fica só o que muda o dia
  // (aula agora ou a próxima, aviso de faltas, em que ponto do ano estamos), sem repetir atalhos.
  const momento = useMomentoDoAno();
  // Só fala de aula de agora ou próxima quando o calendário confirma que há aula nesse dia.
  const letivo = useDiaLetivo();

  if (dados && !dados.aluno.vinculoAtivo) {
    return (
      <main className="pagina">
        <div className="pagina-cabecalho">
          <div>
            <p className="apagado">{data}</p>
            <h1 className="titulo">Olá{dados ? `, ${dados.aluno.primeiroNome}` : ''}</h1>
          </div>
          <div className="nao-imprimir" style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="botao secundario" onClick={recarregar} disabled={carregando}>
              <Icone nome="atualizar" tamanho={18} />
              {carregando ? 'Atualizando…' : 'Atualizar'}
            </button>
          </div>
        </div>
        {dados && !dados.aluno.vinculoAtivo && (
          <section className="cartao" style={{ marginBottom: 16 }}>
            <strong>Seu vínculo de aluno não está mais ativo</strong>
            <p style={{ marginTop: 6, color: 'var(--texto-suave)' }}>
              O SIGAA mostra {dados.aluno.curso ? <>o curso {dados.aluno.curso}</> : 'o seu curso'} como encerrado (por exemplo, concluído). Por isso não há
              turmas nem horário do ano atual. Os boletins dos anos em que você estudou estão em <Link to="/boletim">Boletim</Link>. O histórico continua no{' '}
              <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer">
                SIGAA original
              </a>
              .
            </p>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="pagina">
      <div className="pagina-cabecalho">
        <div>
          <p className="apagado">
            {data}
            {momento && ` · ${fraseDoMomento(momento)}`}
            {atualizadoEm && <span className="so-largo"> · </span>}
            <span className="so-largo">
              <Atualizado em={atualizadoEm} />
            </span>
          </p>
          <h1 className="titulo">Olá{dados ? `, ${dados.aluno.primeiroNome}` : ''}</h1>
        </div>
        <div className="nao-imprimir" style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="botao secundario" onClick={recarregar} disabled={carregando}>
            <Icone nome="atualizar" tamanho={18} />
            {carregando ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </div>

      <Link to="/busca" className="campo-busca falso so-celular-flex" aria-label="Buscar turmas, aulas, arquivos e datas">
        <Icone nome="busca" tamanho={18} />
        <span className="apagado">Buscar turmas, aulas, arquivos e datas</span>
      </Link>

      {erro && !dados && <ErroCarregar erro={erro} tentarDeNovo={recarregar} />}

      {situacao?.agora && letivo.hoje?.aula ? (
        <Link to="/hoje" className="faixa-agora">
          <Icone nome="hoje" />
          <span style={{ flex: 1 }}>
            <strong>Agora:</strong> {situacao.agora.aula.turma.nome}
            <span className="apagado"> · até {rotuloHorario(situacao.agora.aula.faixa).split('–')[1]}</span>
          </span>
          <Icone nome="direita" />
        </Link>
      ) : situacao?.proxima && letivo.em(situacao.proxima.emDias)?.aula ? (
        <Link to="/hoje" className="faixa-agora">
          <Icone nome="hoje" />
          <span style={{ flex: 1 }}>
            <strong>Próxima aula:</strong> {situacao.proxima.aula.turma.nome}
            <span className="apagado">
              {' '}
              · {quando(situacao.proxima.emDias, situacao.proxima.aula.faixa.dia)}, {rotuloHorario(situacao.proxima.aula.faixa).split('–')[0]}
            </span>
          </span>
          <Icone nome="direita" />
        </Link>
      ) : null}

      {dados && <AlertaFaltas />}

      <div className="colunas lateral-primeiro">
        <section className="principal" aria-labelledby="titulo-turmas">
          <div className="secao-titulo">
            <h2 id="titulo-turmas">Turmas{dados?.turmas[0] ? ` de ${dados.turmas[0].periodo}` : ''}</h2>
            {dados && <span className="apagado pequeno">{dados.turmas.length} turmas</span>}
          </div>
          {!dados ? (
            <Esqueleto forma="cartoes" linhas={6} />
          ) : dados.turmas.length === 0 ? (
            <p className="vazio">Nenhuma turma neste período.</p>
          ) : (
            <div className="grade-turmas">
              {ordenar(turmas).map((t) => (
                <CartaoTurma key={t.id} turma={t} />
              ))}
            </div>
          )}
        </section>

        <aside className="lateral" aria-labelledby="titulo-atividades" id="atividades">
          <div className="secao-titulo">
            <h2 id="titulo-atividades">Atividades</h2>
          </div>
          <div className="cartao compacto">
            <MostrarSecao secao={dados?.atividades}>{(lista) => <ListaAtividades lista={lista} />}</MostrarSecao>
            <Link to="/tarefas" style={{ display: 'inline-block', marginTop: 8 }}>
              Abrir A fazer, com as suas tarefas
            </Link>
            <br />
            <Link to="/noticias" style={{ display: 'inline-block', marginTop: 8 }}>
              Ver as notícias de todas as turmas
            </Link>
          </div>
        </aside>
      </div>
    </main>
  );
}

function quando(emDias: number, dia: keyof typeof NOME_DIA): string {
  if (emDias === 0) return 'hoje';
  if (emDias === 1) return 'amanhã';
  return NOME_DIA[dia].toLowerCase();
}

function ordenar(turmas: Turma[]): Turma[] {
  // Técnicas primeiro, depois por nome: mais fácil de achar.
  return [...turmas].sort((a, b) => (a.area === b.area ? a.nome.localeCompare(b.nome, 'pt-BR') : a.area === 'tecnica' ? -1 : 1));
}

function CartaoTurma({ turma }: { turma: Turma }) {
  const grupo = grupoDaTurma(turma);
  const faixa = turma.faixas[0];
  return (
    <Link to={`/turmas/${turma.id}`} className="cartao-turma">
      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <EtiquetaArea area={turma.area} />
        {grupo && <span className="etiqueta">{grupo}</span>}
      </span>
      <span className="nome">{turma.nome}</span>
      <span className="rodape">
        <span>
          {faixa ? `${SIGLA_DIA[faixa.dia]} · ${rotuloHorario(faixa)}` : turma.horarioOriginal || 'Sem horário'}
          {turma.faixas.length > 1 ? ` +${turma.faixas.length - 1}` : ''}
        </span>
        <span>{turma.codigo}</span>
      </span>
    </Link>
  );
}

function ListaAtividades({ lista }: { lista: Atividade[] }) {
  if (lista.length === 0) return <p className="vazio">Nenhuma atividade.</p>;
  const pendentes = lista.filter((a) => !a.concluida).sort((a, b) => a.data.localeCompare(b.data));
  const encerradas = lista.filter((a) => a.concluida).sort((a, b) => b.data.localeCompare(a.data));
  return (
    <ul className="lista">
      {[...pendentes, ...encerradas].map((a) => (
        <li key={`${a.tipo}-${a.turmaNome}-${a.titulo}`}>
          <Link to={a.turmaId ? `/turmas/${a.turmaId}` : '/'} className="item clicavel">
            <span
              className="item-icone"
              style={{ background: a.concluida ? 'var(--borda)' : 'var(--azul-fundo)', color: a.concluida ? 'var(--texto-apagado)' : 'var(--azul-claro)' }}
            >
              <Icone nome="tarefa" tamanho={18} />
            </span>
            <span className="item-corpo">
              <span className="item-titulo" style={{ display: 'block', color: a.concluida ? 'var(--texto-suave)' : undefined }}>
                {a.titulo}
              </span>
              <span className="item-sub" style={{ display: 'block' }}>
                {a.turmaNome} · {a.concluida ? 'encerrada' : 'até'} {dataHora(a.data)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
