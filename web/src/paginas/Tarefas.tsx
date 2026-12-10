import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Atividade, RespostaInicio } from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { Icone } from '../componentes/Icone';
import { Atualizado, ErroCarregar, Esqueleto, Migalhas, dataHora } from '../componentes/Partes';
import { adicionarTarefa, alternarDoSigaa, alternarMinha, apagarMinha, chaveDaAtividade, useTarefas, type MinhaTarefa } from '../tarefas';

type Filtro = 'tudo' | 'sigaa' | 'minhas';

interface Item {
  chave: string;
  titulo: string;
  sub: string;
  /** Dia do prazo "AAAA-MM-DD" (ou null), para agrupar. */
  dia: string | null;
  ordem: string;
  feita: boolean;
  origem: 'sigaa' | 'minha';
  link: string | null;
  alternar: () => void;
  apagar?: () => void;
}

const diaLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const somarDias = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** "A fazer": as atividades com prazo do SIGAA e as tarefas anotadas aqui, por data. */
export function Tarefas() {
  const { dados, erro, carregando, recarregar, atualizadoEm } = useDados<RespostaInicio>('/inicio');
  const guardado = useTarefas();
  const agora = useAgora();
  const [filtro, setFiltro] = useState<Filtro>('tudo');
  const [verFeitas, setVerFeitas] = useState(false);

  const atividades: Atividade[] = dados?.atividades.ok ? dados.atividades.dados : [];
  const feitasSigaa = new Set(guardado.feitasDoSigaa);
  const itens: Item[] = [
    ...atividades.map((a): Item => {
      const chave = chaveDaAtividade(a);
      const tipo = a.tipo === 'avaliacao' ? 'Avaliação' : a.tipo === 'questionario' ? 'Questionário' : 'Tarefa';
      return {
        chave: 's:' + chave,
        titulo: a.titulo,
        sub: `${tipo} · ${a.turmaNome} · até ${dataHora(a.data)}`,
        dia: diaLocal(new Date(a.data)),
        ordem: a.data,
        feita: a.concluida || feitasSigaa.has(chave),
        origem: 'sigaa',
        link: a.turmaId ? `/turmas/${a.turmaId}` : null,
        alternar: () => alternarDoSigaa(chave)
      };
    }),
    ...guardado.minhas.map((t: MinhaTarefa): Item => ({
      chave: 'm:' + t.id,
      titulo: t.titulo,
      sub: [t.materia, t.data ? `para ${new Date(`${t.data}T12:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}` : 'sem data']
        .filter(Boolean)
        .join(' · '),
      dia: t.data,
      ordem: t.data ? `${t.data}T23:59` : '9999',
      feita: t.feita,
      origem: 'minha',
      link: null,
      alternar: () => alternarMinha(t.id),
      apagar: () => apagarMinha(t.id)
    }))
  ].filter((i) => filtro === 'tudo' || (filtro === 'sigaa' ? i.origem === 'sigaa' : i.origem === 'minha'));

  const hoje = diaLocal(agora);
  const amanha = diaLocal(somarDias(agora, 1));
  const fimDaSemana = diaLocal(somarDias(agora, 7));
  const grupo = (i: Item) =>
    i.dia === null
      ? 'Sem data'
      : i.dia < hoje
        ? 'Atrasadas'
        : i.dia === hoje
          ? 'Hoje'
          : i.dia === amanha
            ? 'Amanhã'
            : i.dia <= fimDaSemana
              ? 'Próximos 7 dias'
              : 'Depois';
  const ordemGrupos = ['Atrasadas', 'Hoje', 'Amanhã', 'Próximos 7 dias', 'Depois', 'Sem data'];
  const pendentes = itens.filter((i) => !i.feita).sort((a, b) => a.ordem.localeCompare(b.ordem));
  const feitas = itens.filter((i) => i.feita).sort((a, b) => b.ordem.localeCompare(a.ordem));
  // Atividades do SIGAA encerradas há muito tempo não são "atrasadas": o SIGAA já fechou o prazo.
  const grupos = ordemGrupos.map((g) => [g, pendentes.filter((i) => grupo(i) === g)] as const).filter(([, l]) => l.length > 0);

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['A fazer', null]
        ]}
      />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">A fazer</h1>
          <p className="subtitulo">
            {pendentes.length === 0 ? 'Nada pendente' : `${pendentes.length} por fazer`} · as tarefas que você anota ficam só neste aparelho
          </p>
        </div>
        <Atualizado em={atualizadoEm} carregando={carregando} />
      </div>

      <NovaTarefa materias={(dados?.turmas ?? []).map((t) => t.nome)} />

      <div className="fila-chips" role="group" aria-label="Mostrar" style={{ margin: '16px 0 12px' }}>
        {(
          [
            ['tudo', 'Tudo'],
            ['sigaa', 'Do SIGAA'],
            ['minhas', 'Minhas']
          ] as [Filtro, string][]
        ).map(([id, nome]) => (
          <button key={id} type="button" className="chip" aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
            {nome}
          </button>
        ))}
      </div>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados ? (
        <Esqueleto forma="itens" linhas={5} />
      ) : (
        <>
          {dados.atividades.ok === false && filtro !== 'minhas' && <p className="aviso">{dados.atividades.erro}</p>}
          {grupos.length === 0 && <p className="vazio">Nada por fazer aqui.</p>}
          {grupos.map(([nome, lista]) => (
            <section key={nome} style={{ marginBottom: 16 }}>
              <h2 className="rotulo-secao" style={{ color: nome === 'Atrasadas' ? 'var(--vermelho-texto)' : undefined }}>
                {nome}
              </h2>
              <ListaDeItens itens={lista} />
            </section>
          ))}
          {feitas.length > 0 && (
            <section>
              <button type="button" className="botao secundario" onClick={() => setVerFeitas(!verFeitas)} aria-expanded={verFeitas}>
                {verFeitas ? 'Esconder feitas' : `Ver feitas (${feitas.length})`}
              </button>
              {verFeitas && (
                <div style={{ marginTop: 12 }}>
                  <ListaDeItens itens={feitas} />
                </div>
              )}
            </section>
          )}
          <p className="apagado pequeno" style={{ marginTop: 16 }}>
            Marcar uma atividade do SIGAA como feita vale só aqui; para entregar, use a página da turma.
          </p>
        </>
      )}
    </main>
  );
}

function ListaDeItens({ itens }: { itens: Item[] }) {
  return (
    <ul className="lista cartao compacto">
      {itens.map((i) => (
        <li key={i.chave} className="item" style={{ alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={i.feita}
            onChange={i.alternar}
            aria-label={`${i.feita ? 'Desmarcar' : 'Marcar'} como feita: ${i.titulo}`}
            style={{ width: 22, height: 22, accentColor: 'var(--azul)', flexShrink: 0 }}
          />
          <span className="item-corpo" style={{ opacity: i.feita ? 0.6 : 1 }}>
            {i.link ? (
              <Link to={i.link} className="item-titulo" style={{ display: 'block', textDecoration: i.feita ? 'line-through' : undefined }}>
                {i.titulo}
              </Link>
            ) : (
              <span className="item-titulo" style={{ display: 'block', textDecoration: i.feita ? 'line-through' : undefined }}>
                {i.titulo}
              </span>
            )}
            <span className="item-sub" style={{ display: 'block' }}>
              {i.sub}
            </span>
          </span>
          <span className={`etiqueta ${i.origem === 'sigaa' ? 'azul' : 'verde'}`}>{i.origem === 'sigaa' ? 'SIGAA' : 'Minha'}</span>
          {i.apagar && (
            <button type="button" className="botao-icone" onClick={i.apagar} aria-label={`Apagar: ${i.titulo}`}>
              <Icone nome="fechar" tamanho={16} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function NovaTarefa({ materias }: { materias: string[] }) {
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState('');
  const [materia, setMateria] = useState('');

  function adicionar(e: FormEvent) {
    e.preventDefault();
    const t = titulo.trim();
    if (!t) return;
    adicionarTarefa({ titulo: t.slice(0, 120), data: data || null, materia: materia || null });
    setTitulo('');
    setData('');
    setMateria('');
  }

  return (
    <form className="cartao" onSubmit={adicionar} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <label htmlFor="nova-tarefa" style={{ fontWeight: 600 }}>
        Anotar uma tarefa
      </label>
      <input
        id="nova-tarefa"
        className="campo-texto"
        value={titulo}
        maxLength={120}
        onChange={(e) => setTitulo(e.target.value)}
        placeholder="Ex.: estudar o capítulo 3 para a prova"
      />
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 8 }}>
        <label className="so-leitor" htmlFor="data-tarefa">
          Data
        </label>
        <input
          id="data-tarefa"
          type="date"
          className="campo-texto"
          value={data}
          onChange={(e) => setData(e.target.value)}
          style={{ width: '100%', minWidth: 0 }}
        />
        <label className="so-leitor" htmlFor="materia-tarefa">
          Matéria
        </label>
        <select id="materia-tarefa" className="seletor" value={materia} onChange={(e) => setMateria(e.target.value)} style={{ width: '100%', minWidth: 0 }}>
          <option value="">Sem matéria</option>
          {materias.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>
      <div>
        <button type="submit" className="botao" disabled={!titulo.trim()}>
          Anotar
        </button>
      </div>
    </form>
  );
}
