import { Link } from 'react-router';
import { NOME_DIA, SIGLA_DIA, rotuloHorario, situacaoAgora, type Atividade, type RespostaInicio, type Turma } from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { ErroCarregar, Esqueleto, EtiquetaArea, MostrarSecao, dataHora, dataPorExtenso, textoTurma } from '../componentes/Partes';

export function Inicio() {
  const { dados, erro, carregando, recarregar } = useDados<RespostaInicio>('/inicio');
  const agora = useAgora();

  const data = dataPorExtenso(agora);
  const situacao = dados ? situacaoAgora(dados.turmas, agora) : null;

  if (dados && !dados.aluno.vinculoAtivo) {
    return (
      <main className="pagina">
        <div className="pagina-cabecalho">
          <div>
            <p className="apagado">{data}</p>
            <h1 className="titulo">Olá{dados ? `, ${dados.aluno.primeiroNome}` : ''}</h1>
          </div>
          <div className="nao-imprimir" style={{ display: 'flex', gap: 10 }}>
            <Link to="/sobre" className="botao secundario">
              Sobre
            </Link>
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
        <div className="atalhos">
          <Link to="/boletim" className="atalho">
            <span className="item-icone" style={{ background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }}>
              <Icone nome="boletim" />
            </span>
            <span>
              <strong>Boletim</strong>
              <span className="item-sub" style={{ display: 'block' }}>
                Notas e faltas de cada ano
              </span>
            </span>
          </Link>
          <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer" className="atalho">
            <span className="item-icone" style={{ background: 'var(--laranja-fundo)', color: 'var(--laranja-texto)' }}>
              <Icone nome="externo" />
            </span>
            <span>
              <strong>SIGAA original</strong>
              <span className="item-sub" style={{ display: 'block' }}>
                Histórico e outros documentos
              </span>
            </span>
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="pagina">
      <div className="pagina-cabecalho">
        <div>
          <p className="apagado">{data}</p>
          <h1 className="titulo">Olá{dados ? `, ${dados.aluno.primeiroNome}` : ''}</h1>
        </div>
        <div className="nao-imprimir" style={{ display: 'flex', gap: 10 }}>
          <Link to="/sobre" className="botao secundario">
            Sobre
          </Link>
          <button type="button" className="botao secundario" onClick={recarregar} disabled={carregando}>
            <Icone nome="atualizar" tamanho={18} />
            {carregando ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </div>

      {erro && !dados && <ErroCarregar erro={erro} tentarDeNovo={recarregar} />}

      {situacao?.agora ? (
        <Link to="/hoje" className="faixa-agora">
          <Icone nome="hoje" />
          <span style={{ flex: 1 }}>
            <strong>Agora:</strong> {situacao.agora.aula.turma.nome}
            <span className="apagado"> · até {rotuloHorario(situacao.agora.aula.faixa).split('–')[1]}</span>
          </span>
          <Icone nome="direita" />
        </Link>
      ) : situacao?.proxima ? (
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

      <div className="atalhos">
        <Link to="/boletim" className="atalho">
          <span className="item-icone" style={{ background: 'var(--azul-fundo)', color: 'var(--azul-claro)' }}>
            <Icone nome="boletim" />
          </span>
          <span>
            <strong>Boletim</strong>
            <span className="item-sub" style={{ display: 'block' }}>
              Notas, faltas e quanto falta
            </span>
          </span>
        </Link>
        <Link to="/horario" className="atalho">
          <span className="item-icone" style={{ background: 'var(--verde-fundo)', color: 'var(--verde)' }}>
            <Icone nome="horario" />
          </span>
          <span>
            <strong>Horário</strong>
            <span className="item-sub" style={{ display: 'block' }}>
              Semana completa
            </span>
          </span>
        </Link>
        <a href={SIGAA_ORIGINAL} target="_blank" rel="noreferrer" className="atalho">
          <span className="item-icone" style={{ background: 'var(--laranja-fundo)', color: 'var(--laranja-texto)' }}>
            <Icone nome="externo" />
          </span>
          <span>
            <strong>SIGAA original</strong>
            <span className="item-sub" style={{ display: 'block' }}>
              Declaração, calendário e mais
            </span>
          </span>
        </a>
      </div>

      <div className="colunas lateral-primeiro">
        <section className="principal" aria-labelledby="titulo-turmas">
          <div className="secao-titulo">
            <h2 id="titulo-turmas">Turmas{dados?.turmas[0] ? ` de ${dados.turmas[0].periodo}` : ''}</h2>
            {dados && <span className="apagado pequeno">{dados.turmas.length} turmas</span>}
          </div>
          {!dados ? (
            <Esqueleto linhas={4} altura={60} />
          ) : dados.turmas.length === 0 ? (
            <p className="vazio">Nenhuma turma neste período.</p>
          ) : (
            <div className="grade-turmas">
              {ordenar(dados.turmas).map((t) => (
                <CartaoTurma key={t.id} turma={t} />
              ))}
            </div>
          )}
        </section>

        <aside className="lateral" aria-labelledby="titulo-atividades">
          <div className="secao-titulo">
            <h2 id="titulo-atividades">Atividades</h2>
          </div>
          <div className="cartao compacto">
            <MostrarSecao secao={dados?.atividades}>{(lista) => <ListaAtividades lista={lista} />}</MostrarSecao>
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
  const grupo = turma.area === 'tecnica' ? textoTurma(turma.numeroTurma) : null;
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
