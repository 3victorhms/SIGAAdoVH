import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Noticia, RespostaInicio, Turma } from 'compartilhado';
import { api } from '../api';
import { carregar, lerDoCache, useAgora, useDados, useVersaoDoCache } from '../dados';
import { Icone } from '../componentes/Icone';
import { marcarLidas, useLidas } from '../noticiasLidas';
import { ErroCarregar, Esqueleto, Migalhas, Voltar } from '../componentes/Partes';

/** Uma notícia conta como nova por estes dias depois de publicada, até ser aberta. */
const DIAS_DE_NOVA = 7;

const caminho = (turmaId: string) => `/turmas/${encodeURIComponent(turmaId)}/noticias`;

/** Nome sem o " — 3ª série" do fim, que se repete em todas as matérias do ano. */
export const nomeCurto = (nome: string) => nome.replace(/\s*[—–-]\s*\d+[ªaº°]?\s*(série|ano)\s*$/i, '');

// ---------- datas

function quando(iso: string | null | undefined, agora: Date): string {
  if (!iso) return 'sem data';
  const d = new Date(iso);
  const dia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dias = Math.round((dia(agora) - dia(d)) / 86_400_000);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (dias === 0) return `hoje, ${hora}`;
  if (dias === 1) return `ontem, ${hora}`;
  if (dias > 1 && dias < 7) return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: d.getFullYear() === agora.getFullYear() ? undefined : 'numeric' });
}

interface Item extends Noticia {
  chave: string;
  turma: Turma;
}

/** As notícias que os professores publicam em cada turma, juntas e da mais nova para a mais antiga. */
export function Noticias() {
  const inicio = useDados<RespostaInicio>('/inicio');
  useVersaoDoCache();
  const agora = useAgora(60_000);
  const lidasAgora = useLidas();
  const [turmaEscolhida, setTurmaEscolhida] = useState<string>('todas');
  const [aberta, setAberta] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<{ feitos: number; total: number } | null>(null);
  const emAndamento = useRef(false);

  const turmas = inicio.dados?.turmas ?? [];

  async function lerTurmas(lista: Turma[]) {
    if (emAndamento.current || !lista.length) return;
    emAndamento.current = true;
    setProgresso({ feitos: 0, total: lista.length });
    // Uma turma por vez: o SIGAA atende uma página de cada vez por conta, e cada notícia é uma página.
    for (const [n, t] of lista.entries()) {
      await carregar(caminho(t.id));
      setProgresso({ feitos: n + 1, total: lista.length });
    }
    setProgresso(null);
    emAndamento.current = false;
  }

  // Ao abrir: lê as turmas que ainda não foram lidas nesta visita ao app.
  const faltam = turmas.filter((t) => lerDoCache<Noticia[]>(caminho(t.id)) === undefined).map((t) => t.id);
  const chaveFaltam = faltam.join(',');
  useEffect(() => {
    if (chaveFaltam) void lerTurmas(turmas.filter((t) => chaveFaltam.split(',').includes(t.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveFaltam]);

  async function atualizar() {
    await api('/atualizar', { metodo: 'POST' }).catch(() => undefined);
    await lerTurmas(turmas);
  }

  const itens: Item[] = turmas
    .flatMap((t) => (lerDoCache<Noticia[]>(caminho(t.id)) ?? []).map((n) => ({ ...n, chave: `${t.id}:${n.id}`, turma: t })))
    .sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''));

  const ehNova = (n: Item) => !lidasAgora.includes(n.chave) && !!n.data && agora.getTime() - new Date(n.data).getTime() < DIAS_DE_NOVA * 86_400_000;
  const novas = itens.filter(ehNova);
  const comNoticia = turmas.filter((t) => itens.some((n) => n.turma.id === t.id));
  const visiveis = itens.filter((n) => turmaEscolhida === 'todas' || n.turma.id === turmaEscolhida);
  const lendo = progresso !== null;

  return (
    <main className="pagina" style={{ maxWidth: 760 }}>
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Notícias das turmas', null]
        ]}
      />
      <Voltar />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Notícias das turmas</h1>
          <p className="subtitulo" aria-live="polite">
            {lendo
              ? `Lendo as turmas no SIGAA… ${progresso.feitos} de ${progresso.total}`
              : itens.length === 0
                ? 'Os avisos que os professores publicam em cada turma aparecem aqui.'
                : novas.length
                  ? `${novas.length} ${novas.length === 1 ? 'nova' : 'novas'} nos últimos ${DIAS_DE_NOVA} dias`
                  : 'Nenhuma notícia nova'}
          </p>
        </div>
        <button type="button" className="botao secundario" onClick={() => void atualizar()} disabled={lendo}>
          <Icone nome="atualizar" tamanho={18} />
          Atualizar
        </button>
      </div>

      {inicio.erro && !inicio.dados && <ErroCarregar erro={inicio.erro} tentarDeNovo={inicio.recarregar} />}

      {comNoticia.length > 1 && (
        <div className="fila-chips" role="group" aria-label="Filtrar por turma" style={{ marginBottom: 12 }}>
          <button type="button" className="chip" aria-pressed={turmaEscolhida === 'todas'} onClick={() => setTurmaEscolhida('todas')}>
            Todas
          </button>
          {comNoticia.map((t) => (
            <button key={t.id} type="button" className="chip" aria-pressed={turmaEscolhida === t.id} onClick={() => setTurmaEscolhida(t.id)}>
              {nomeCurto(t.nome)}
            </button>
          ))}
        </div>
      )}

      {itens.length === 0 && (lendo || inicio.carregando) && <Esqueleto linhas={4} forma="cartoes" />}
      {itens.length === 0 && !lendo && !inicio.carregando && inicio.dados && (
        <section className="cartao">
          <p className="apagado" style={{ margin: 0 }}>
            Nenhuma turma tem notícia publicada. Quando um professor publicar, ela aparece aqui.
          </p>
        </section>
      )}

      <ul className="lista-noticias">
        {visiveis.map((n) => {
          const estaAberta = aberta === n.chave;
          const nova = ehNova(n);
          return (
            <li key={n.chave}>
              <button
                type="button"
                className={'noticia' + (nova ? ' nova' : '')}
                aria-expanded={estaAberta}
                onClick={() => {
                  setAberta(estaAberta ? null : n.chave);
                  marcarLidas([n.chave]);
                }}
              >
                <span className="noticia-topo">
                  {nova && <span className="ponto-novo" aria-label="Nova" />}
                  <span className="noticia-turma">{nomeCurto(n.turma.nome)}</span>
                  <span>· {quando(n.data, agora)}</span>
                </span>
                <span className="noticia-titulo">{n.titulo}</span>
                {n.texto ? (
                  <span className={'noticia-texto' + (estaAberta ? '' : ' cortado')}>{n.texto}</span>
                ) : (
                  estaAberta && <span className="noticia-texto apagado">O texto desta notícia não abriu. Veja na página da turma no SIGAA.</span>
                )}
              </button>
              {estaAberta && (
                <Link to={`/turmas/${n.turma.id}`} className="pequeno" style={{ display: 'inline-block', margin: '6px 4px 0' }}>
                  Abrir a turma
                </Link>
              )}
            </li>
          );
        })}
      </ul>

      {novas.length > 1 && !lendo && (
        <button type="button" className="link-botao" style={{ marginTop: 12 }} onClick={() => marcarLidas(novas.map((n) => n.chave))}>
          Marcar todas como lidas
        </button>
      )}
    </main>
  );
}
