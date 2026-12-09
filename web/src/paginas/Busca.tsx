import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { CalendarioAcademico, RespostaInicio, RespostaTurma } from 'compartilhado';
import { carregar, lerDoCache, useDados, useVersaoDoCache } from '../dados';
import { Icone } from '../componentes/Icone';
import { dataCurta } from '../componentes/Partes';

type Grupo = 'datas' | 'turmas' | 'aulas' | 'arquivos';
interface Item {
  grupo: Grupo;
  titulo: string;
  sub: string;
  /** Texto onde a busca procura (título, descrição, professor…). */
  texto: string;
  href: string;
  /** Para ordenar datas (AAAA-MM-DD ou ISO). */
  data?: string;
}

const GRUPOS: [Grupo, string][] = [
  ['datas', 'Datas e prazos'],
  ['turmas', 'Turmas'],
  ['aulas', 'Nas aulas'],
  ['arquivos', 'Arquivos']
];
const POR_GRUPO = 30;

/** Sem acento e em minúsculas, para "quimica" achar "Química". */
export const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Busca em tudo o que o app já trouxe do SIGAA: turmas, prazos, calendário acadêmico e as aulas e
 * arquivos das turmas já abertas neste aparelho. Nada sai do aparelho para buscar.
 */
export function Busca() {
  const [params, setParams] = useSearchParams();
  const termo = params.get('q') ?? '';
  const [filtro, setFiltro] = useState<Grupo | 'tudo'>('tudo');
  const [carregando, setCarregando] = useState<{ feitos: number; total: number } | null>(null);
  const navegar = useNavigate();
  const inicio = useDados<RespostaInicio>('/inicio');
  const calendario = useDados<CalendarioAcademico>('/calendario');
  const versao = useVersaoDoCache();

  const turmas = inicio.dados?.turmas ?? [];
  const naoAbertas = turmas.filter((t) => !lerDoCache<RespostaTurma>(`/turmas/${encodeURIComponent(t.id)}`));

  // O índice é refeito quando o cache muda (uma turma aberta traz as aulas dela).
  const itens = useMemo(() => montarIndice(inicio.dados, calendario.dados, versao), [inicio.dados, calendario.dados, versao]);

  const palavras = normalizar(termo).split(/\s+/).filter(Boolean);
  const achados = palavras.length ? itens.filter((i) => palavras.every((p) => normalizar(i.texto).includes(p))) : [];
  const porGrupo = new Map<Grupo, Item[]>(GRUPOS.map(([g]) => [g, achados.filter((i) => i.grupo === g)]));
  porGrupo.set(
    'datas',
    [...porGrupo.get('datas')!].sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''))
  );

  async function incluirTodas() {
    setCarregando({ feitos: 0, total: naoAbertas.length });
    // Uma turma por vez: o SIGAA atende uma página de cada vez por conta.
    for (const [n, t] of naoAbertas.entries()) {
      await carregar(`/turmas/${encodeURIComponent(t.id)}`);
      setCarregando({ feitos: n + 1, total: naoAbertas.length });
    }
    setCarregando(null);
  }

  return (
    <main className="pagina" style={{ maxWidth: 820 }}>
      <form
        className="busca-topo"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <label className="campo-busca">
          <Icone nome="busca" tamanho={18} />
          <span className="so-leitor">Buscar</span>
          <input
            type="search"
            autoFocus
            placeholder="Buscar turmas, aulas, arquivos e datas"
            value={termo}
            onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          />
        </label>
        <button type="button" className="link-botao" onClick={() => navegar(-1)} style={{ minHeight: 44 }}>
          Cancelar
        </button>
      </form>

      {palavras.length > 0 && (
        <div className="fila-chips" role="group" aria-label="Filtrar resultados">
          <button type="button" className="chip" aria-pressed={filtro === 'tudo'} onClick={() => setFiltro('tudo')}>
            Tudo · {achados.length}
          </button>
          {GRUPOS.map(([g, nome]) => (
            <button key={g} type="button" className="chip" aria-pressed={filtro === g} onClick={() => setFiltro(g)} disabled={porGrupo.get(g)!.length === 0}>
              {nome} · {porGrupo.get(g)!.length}
            </button>
          ))}
        </div>
      )}

      {palavras.length > 0 && achados.length === 0 && <p className="vazio">Nada encontrado para “{termo}”.</p>}

      {GRUPOS.filter(([g]) => (filtro === 'tudo' || filtro === g) && porGrupo.get(g)!.length > 0).map(([g, nome]) => {
        const lista = porGrupo.get(g)!;
        return (
          <section key={g} className="resultado-grupo" aria-label={nome}>
            <h2 className="rotulo-secao">{nome}</h2>
            <ul className="lista cartao compacto">
              {lista.slice(0, POR_GRUPO).map((i, n) => (
                <li key={n}>
                  <Link to={i.href} className="item clicavel">
                    <Icone nome={g === 'datas' ? 'calendario' : g === 'arquivos' ? 'arquivo' : g === 'turmas' ? 'boletim' : 'nota'} />
                    <span className="item-corpo">
                      <span className="item-titulo" style={{ display: 'block' }}>
                        <Destaque texto={i.titulo} palavras={palavras} />
                      </span>
                      <span className="item-sub">
                        <Destaque texto={trecho(i, palavras)} palavras={palavras} />
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {lista.length > POR_GRUPO && <p className="apagado pequeno">E mais {lista.length - POR_GRUPO}. Escreva mais uma palavra para achar.</p>}
          </section>
        );
      })}

      <section className="cartao" style={{ marginTop: 16 }}>
        <p className="apagado pequeno" style={{ margin: 0 }}>
          A busca olha o que já está neste aparelho: turmas, prazos, calendário e as aulas das turmas que você abriu
          {turmas.length > 0 && ` (${turmas.length - naoAbertas.length} de ${turmas.length})`}.
        </p>
        {naoAbertas.length > 0 &&
          (carregando ? (
            <p role="status" style={{ marginTop: 8 }}>
              Trazendo as aulas do SIGAA… {carregando.feitos} de {carregando.total}
            </p>
          ) : (
            <button type="button" className="botao secundario" style={{ marginTop: 10 }} onClick={incluirTodas}>
              Incluir as {naoAbertas.length} turmas que faltam
            </button>
          ))}
      </section>
    </main>
  );
}

function montarIndice(inicio: RespostaInicio | undefined, calendario: CalendarioAcademico | undefined, _versao: number): Item[] {
  const itens: Item[] = [];
  const turmas = inicio?.turmas ?? [];
  for (const t of turmas) {
    const professores = [...new Set(t.faixas.map((f) => f.professor).filter(Boolean))];
    const salas = [...new Set(t.faixas.map((f) => f.sala).filter(Boolean))];
    itens.push({
      grupo: 'turmas',
      titulo: t.nome,
      sub: [t.codigo, ...professores, ...salas].join(' · '),
      texto: [t.nome, t.codigo, ...professores, ...salas].join(' '),
      href: `/turmas/${t.id}`
    });
    const daTurma = lerDoCache<RespostaTurma>(`/turmas/${encodeURIComponent(t.id)}`);
    if (daTurma?.topicos.ok) {
      for (const aula of daTurma.topicos.dados) {
        itens.push({
          grupo: 'aulas',
          titulo: `${aula.titulo}`,
          sub: `${t.nome} · aula de ${dataCurta(aula.inicio)}`,
          texto: [aula.titulo, aula.texto].join(' '),
          href: `/turmas/${t.id}?aba=aulas&q=${encodeURIComponent(aula.titulo)}`
        });
        for (const a of aula.anexos.filter((x) => x.tipo === 'arquivo')) {
          itens.push({
            grupo: 'arquivos',
            titulo: a.titulo || 'Arquivo',
            sub: `${t.nome} · aula de ${dataCurta(aula.inicio)}`,
            texto: a.titulo,
            href: `/turmas/${t.id}?aba=aulas&q=${encodeURIComponent(a.titulo)}`
          });
        }
      }
    }
  }
  if (inicio?.atividades.ok) {
    for (const a of inicio.atividades.dados) {
      const tipo = a.tipo === 'avaliacao' ? 'Avaliação' : a.tipo === 'questionario' ? 'Questionário' : 'Tarefa';
      itens.push({
        grupo: 'datas',
        titulo: a.titulo,
        sub: `${tipo} · ${a.turmaNome} · ${dataCurta(a.data)}`,
        texto: [a.titulo, a.turmaNome, tipo].join(' '),
        href: a.turmaId ? `/turmas/${a.turmaId}?aba=atividades` : '/hoje',
        data: a.data
      });
    }
  }
  if (calendario) {
    const ver = (nome: string, inicioIso: string, fim?: string) =>
      itens.push({
        grupo: 'datas',
        titulo: nome,
        sub: `Calendário acadêmico · ${formatarDia(inicioIso)}${fim && fim !== inicioIso ? ` a ${formatarDia(fim)}` : ''}`,
        texto: nome,
        href: '/calendario',
        data: inicioIso
      });
    for (const e of calendario.etapas) {
      if (e.inicio) ver(`Início do ${e.nome}`, e.inicio);
      if (e.fim) ver(`Fim do ${e.nome}`, e.fim);
      for (const ev of e.eventos) ver(ev.nome, ev.data);
    }
    for (const p of calendario.periodos) ver(p.nome, p.inicio, p.fim);
  }
  return itens;
}

function formatarDia(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** Linha de baixo: o subtítulo, ou o pedaço do texto da aula onde a palavra aparece. */
function trecho(i: Item, palavras: string[]): string {
  if (i.grupo !== 'aulas') return i.sub;
  const n = normalizar(i.texto);
  const pos = Math.min(...palavras.map((p) => n.indexOf(p)).filter((x) => x >= 0));
  if (!Number.isFinite(pos) || pos < i.titulo.length) return i.sub;
  const inicio = Math.max(0, pos - 40);
  return `${i.sub} · …${i.texto.slice(inicio, pos + 80).trim()}…`;
}

function Destaque({ texto, palavras }: { texto: string; palavras: string[] }) {
  const n = normalizar(texto);
  // Marca a primeira ocorrência de cada palavra (o texto sem acento tem o mesmo tamanho).
  const trechos = palavras
    .map((p) => [n.indexOf(p), p.length] as const)
    .filter(([i]) => i >= 0)
    .sort((a, b) => a[0] - b[0]);
  if (trechos.length === 0 || n.length !== texto.length) return <>{texto}</>;
  const partes: React.ReactNode[] = [];
  let atual = 0;
  for (const [i, tam] of trechos) {
    if (i < atual) continue;
    partes.push(texto.slice(atual, i), <mark key={i}>{texto.slice(i, i + tam)}</mark>);
    atual = i + tam;
  }
  partes.push(texto.slice(atual));
  return <>{partes}</>;
}
