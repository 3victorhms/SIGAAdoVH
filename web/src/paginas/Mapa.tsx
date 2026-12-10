import type { KeyboardEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { lugarDaSala, nomeDoLugar, type LugarCampus, type RespostaInicio } from 'compartilhado';
import { useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { Icone } from '../componentes/Icone';
import { Migalhas, Voltar } from '../componentes/Partes';

/** Pontos do desenho: os blocos e o ginásio (onde há aulas) e os outros lugares do campus. */
type Ponto = LugarCampus | 'portaria' | 'cantina' | 'restaurante';

interface Lugar {
  ponto: Ponto;
  nome: string;
  /** Uma linha sobre o lugar. */
  resumo: string;
  /** O que se sabe que tem lá (além das salas de aula do aluno). */
  tem: string[];
  andares?: number;
}

/** Cada lugar tem sua tela (/mapa/bloco-b…). O que tem em cada um vem de quem conhece o campus. */
const LUGARES: Record<string, Lugar> = {
  'bloco-a': { ponto: 'A', nome: 'Bloco A', resumo: 'Ao longo da rua, à esquerda de quem entra', tem: ['Sala do Grêmio'], andares: 2 },
  'bloco-b': { ponto: 'B', nome: 'Bloco B', resumo: 'O das salas de aula, em frente à portaria', tem: [], andares: 2 },
  ginasio: { ponto: 'quadra', nome: 'Ginásio poliesportivo', resumo: 'Quadra coberta, atrás do Bloco B', tem: ['Aulas de Educação Física'] },
  portaria: { ponto: 'portaria', nome: 'Portaria', resumo: 'Entrada do campus, pela Rua 19 de Novembro', tem: ['Achados e perdidos'] },
  cantina: { ponto: 'cantina', nome: 'Cantina', resumo: 'Perto do estacionamento, à esquerda da rua interna', tem: [] },
  restaurante: { ponto: 'restaurante', nome: 'Restaurante', resumo: 'Ainda em projeto (edital de 2024)', tem: [] }
};
const ORDEM = ['bloco-b', 'bloco-a', 'ginasio', 'portaria', 'cantina', 'restaurante'];
const slugDoPonto = (p: Ponto) => ORDEM.find((s) => LUGARES[s]!.ponto === p)!;

/** Salas das aulas da semana do aluno, com os nomes das aulas em cada uma. */
function useSalasDaSemana(): Map<string, string[]> {
  const { dados } = useDados<RespostaInicio>('/inicio');
  const ajustes = useAjustes();
  const salas = new Map<string, string[]>();
  for (const t of aplicarAjustes(dados?.turmas ?? [], ajustes, dados?.horarios))
    for (const f of t.faixas) {
      if (!f.sala) continue;
      const aulas = salas.get(f.sala) ?? [];
      if (!aulas.includes(t.nome)) aulas.push(t.nome);
      salas.set(f.sala, aulas);
    }
  return salas;
}

/**
 * "Onde fica": mapa do campus com o bloco da sala em destaque e o caminho desde a portaria.
 * Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024). Tocar num
 * lugar abre a tela dele. A posição das salas dentro dos blocos e o andar ainda não estão no mapa.
 */
export function Mapa() {
  const [busca, setBusca] = useSearchParams();
  const navegar = useNavigate();
  const salas = useSalasDaSemana();
  const sala = busca.get('sala');
  const lugar = lugarDaSala(sala);
  const aula = busca.get('aula') ?? (sala ? salas.get(sala)?.join(', ') : null);

  return (
    <main className="pagina" style={{ maxWidth: 720 }}>
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Mapa do campus', null]
        ]}
      />
      <Voltar soCelular />
      <h1 className="titulo">{sala ? 'Onde fica' : 'Mapa do campus'}</h1>

      {sala && (
        <section className="cartao destaque-sala" aria-live="polite">
          <p className="rotulo">{lugar ? nomeDoLugar(lugar) : 'Sala'}</p>
          <p style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{sala}</p>
          {aula && <p style={{ color: 'var(--texto-suave)', marginTop: 2 }}>{aula}</p>}
        </section>
      )}

      {salas.size > 1 && (
        <div className="fila-chips" role="group" aria-label="Suas salas nesta semana">
          {[...salas.keys()].map((s) => (
            <button key={s} type="button" className="chip" aria-pressed={s === sala} onClick={() => setBusca({ sala: s }, { replace: true })}>
              {s.split(' · ').slice(0, 2).join(' · ')}
            </button>
          ))}
        </div>
      )}

      <section className="cartao" style={{ padding: 10 }}>
        <MapaCampus destaque={lugar} aoEscolher={(p) => navegar(`/mapa/${slugDoPonto(p)}`)} />
        <p className="apagado pequeno" style={{ margin: '6px 6px 2px' }}>
          Toque num prédio para ver o que tem nele.
        </p>
      </section>

      {sala && (
        <section className="cartao lista-mapa">
          <div className="item">
            <Icone nome="inicio" />
            <span className="item-corpo">{comoChegar(lugar, sala)}</span>
          </div>
          {lugar && lugar !== 'quadra' && (
            <div className="item">
              <Icone nome="andar" />
              <span className="item-corpo">
                <strong>Andar:</strong> ainda não sabemos · o {nomeDoLugar(lugar)} tem 2 andares
              </span>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="titulo-lugares">
        <div className="secao-titulo">
          <h2 id="titulo-lugares">Lugares do campus</h2>
        </div>
        <nav className="cartao compacto lista" aria-labelledby="titulo-lugares">
          {ORDEM.map((slug) => {
            const l = LUGARES[slug]!;
            const minhas = [...salas.keys()].filter((s) => lugarDaSala(s) === l.ponto).length;
            return (
              <Link key={slug} to={`/mapa/${slug}`} className="item clicavel">
                <Icone nome={l.ponto === 'portaria' ? 'inicio' : 'mapa'} />
                <span className="item-corpo">
                  <span className="item-titulo" style={{ display: 'block' }}>
                    {l.nome}
                  </span>
                  <span className="item-sub">
                    {[minhas ? `${minhas} ${minhas === 1 ? 'sala sua' : 'salas suas'}` : null, ...l.tem].filter(Boolean).join(' · ') || l.resumo}
                  </span>
                </span>
                <Icone nome="direita" tamanho={18} />
              </Link>
            );
          })}
        </nav>
      </section>

      <p className="apagado pequeno">
        Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024). O restaurante ainda é projeto. Viu algo errado?{' '}
        <Link to="/relatar">Avise aqui</Link>.
      </p>
    </main>
  );
}

/** Tela de um lugar do campus: onde fica, como chegar, o que tem e as suas aulas lá. */
export function LugarDoCampus() {
  const { lugar: slug = '' } = useParams();
  const navegar = useNavigate();
  const salas = useSalasDaSemana();
  const l = LUGARES[slug];

  if (!l) {
    return (
      <main className="pagina" style={{ maxWidth: 720 }}>
        <Voltar para="/mapa" rotulo="Mapa do campus" />
        <p className="vazio">Esse lugar não está no mapa.</p>
      </main>
    );
  }
  const minhas = [...salas.entries()].filter(([s]) => lugarDaSala(s) === l.ponto);

  return (
    <main className="pagina" style={{ maxWidth: 720 }}>
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Mapa do campus', '/mapa'],
          [l.nome, null]
        ]}
      />
      <Voltar soCelular />
      <div>
        <h1 className="titulo">{l.nome}</h1>
        <p className="subtitulo">{l.resumo}</p>
      </div>

      <section className="cartao" style={{ padding: 10 }}>
        <MapaCampus destaque={l.ponto} aoEscolher={(p) => p !== l.ponto && navegar(`/mapa/${slugDoPonto(p)}`, { replace: true })} />
      </section>

      <section className="cartao lista-mapa">
        <div className="item">
          <Icone nome="inicio" />
          <span className="item-corpo">{comoChegar(l.ponto, null)}</span>
        </div>
        {l.andares && (
          <div className="item">
            <Icone nome="andar" />
            <span className="item-corpo">
              <strong>{l.andares} andares.</strong> Em que andar fica cada sala ainda não está no mapa.
            </span>
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-tem">
        <div className="secao-titulo">
          <h2 id="titulo-tem">O que tem aqui</h2>
        </div>
        <div className="cartao compacto lista">
          {l.tem.map((t) => (
            <div key={t} className="item">
              <Icone nome="aviso" />
              <span className="item-corpo item-titulo">{t}</span>
            </div>
          ))}
          {minhas.map(([s, aulas]) => (
            <Link key={s} to={`/mapa?${new URLSearchParams({ sala: s })}`} className="item clicavel">
              <Icone nome="horario" />
              <span className="item-corpo">
                <span className="item-titulo" style={{ display: 'block' }}>
                  {s}
                </span>
                <span className="item-sub">
                  {aulas.length === 1 ? 'Sua aula aqui: ' : 'Suas aulas aqui: '}
                  {aulas.length > 3 ? `${aulas.slice(0, 2).join(', ')} e mais ${aulas.length - 2}` : aulas.join(', ')}
                </span>
              </span>
              <Icone nome="direita" tamanho={18} />
            </Link>
          ))}
          {l.tem.length === 0 && minhas.length === 0 && <p className="vazio">Ainda não sabemos o que tem aqui.</p>}
        </div>
      </section>

      <p className="apagado pequeno">
        Sabe de mais alguma coisa que tem aqui (uma sala, um laboratório, a secretaria)? <Link to="/relatar">Conte para a gente</Link>.
      </p>
    </main>
  );
}

function comoChegar(lugar: Ponto | null, sala: string | null): string {
  if (lugar === 'B')
    return 'Entre pela portaria (Rua 19 de Novembro) e siga em frente pela rua interna, com o estacionamento à esquerda. O Bloco B fica logo à frente.';
  if (lugar === 'A') return 'Entre pela portaria (Rua 19 de Novembro) e vire à esquerda: o Bloco A fica ao longo da rua.';
  if (lugar === 'quadra') return 'Entre pela portaria e siga em frente até o fundo do terreno: o ginásio fica atrás do Bloco B.';
  if (lugar === 'portaria') return 'Fica na Rua 19 de Novembro. É por onde todo mundo entra no campus.';
  if (lugar === 'cantina') return 'Entre pela portaria, siga pela rua interna e vire à esquerda antes do Bloco B, passando pelo estacionamento.';
  if (lugar === 'restaurante') return 'Vai ficar à direita da rua interna, perto da Rua 31 de Março. Ainda não foi construído.';
  if (sala) return 'O quadro de horários não diz em que bloco fica esta sala. Pergunte na portaria ou a um colega.';
  return 'Escolha uma aula em Hoje ou no Horário para ver onde fica a sala.';
}

/** Caminho tracejado da portaria até cada lugar, pela rua interna. */
const CAMINHOS: Partial<Record<Ponto, string>> = {
  B: 'M204 233 V160 H230 V153',
  A: 'M200 233 V218 H186',
  quadra: 'M204 233 V160 H200 V115 H251 V102',
  cantina: 'M204 233 V160 H127',
  restaurante: 'M204 233 V191 H308'
};

/**
 * Desenho simplificado da planta de implantação (prédios, ruas e portaria). Com `aoEscolher`,
 * cada prédio é tocável (e alcançável pelo teclado) e leva à tela dele.
 */
export function MapaCampus({ destaque, aoEscolher }: { destaque: Ponto | null; aoEscolher?: (p: Ponto) => void }) {
  const cor = (p: Ponto) =>
    destaque === p
      ? { fill: 'var(--azul-botao)', stroke: 'var(--azul-claro)', texto: '#fff' }
      : { fill: 'var(--mapa-sem-registro)', stroke: 'var(--borda)', texto: 'var(--texto-apagado)' };
  const tocavel = (p: Ponto, nome: string) =>
    aoEscolher
      ? {
          role: 'link',
          tabIndex: 0,
          'aria-label': `${nome}: ver o que tem`,
          className: 'mapa-tocavel',
          onClick: () => aoEscolher(p),
          onKeyDown: (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              aoEscolher(p);
            }
          }
        }
      : {};
  const a = cor('A');
  const b = cor('B');
  const g = cor('quadra');
  const c = cor('cantina');
  const caminho = destaque ? CAMINHOS[destaque] : null;
  const descricao = destaque
    ? `Mapa do campus com ${LUGARES[slugDoPonto(destaque)]!.nome} em destaque${caminho ? ' e o caminho a partir da portaria' : ''}`
    : 'Mapa do campus';
  return (
    <svg viewBox="0 0 358 276" role={aoEscolher ? 'group' : 'img'} aria-label={descricao} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <polygon points="10,239 182,10 294,10 294,109 351,109 351,239" fill="var(--superficie-2)" stroke="var(--borda)" strokeWidth="1.5" />
      <rect x="86" y="167" width="109" height="37" rx="4" fill="none" stroke="var(--borda)" strokeDasharray="4 3" />
      <text x="140" y="189" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)">
        Estacionamento
      </text>
      <g {...tocavel('quadra', 'Ginásio')}>
        <rect x="228" y="41" width="47" height="60" rx="3" fill={g.fill} stroke={g.stroke} strokeWidth="1.5" />
        <text x="251" y="74" textAnchor="middle" fontSize="9" fontWeight="600" fill={g.texto}>
          Ginásio
        </text>
      </g>
      <g {...tocavel('cantina', 'Cantina')}>
        {/* Área de toque maior que o desenho, que é pequeno. */}
        <rect x="98" y="128" width="42" height="32" fill="transparent" />
        <rect x="112" y="145" width="13" height="10" rx="2" fill={c.fill} stroke={c.stroke} />
        <text x="118" y="139" textAnchor="middle" fontSize="9" fill={destaque === 'cantina' ? 'var(--azul-claro)' : 'var(--texto-apagado)'}>
          Cantina
        </text>
      </g>
      <g {...tocavel('restaurante', 'Restaurante')}>
        <rect
          x="310"
          y="167"
          width="24"
          height="48"
          rx="3"
          fill={destaque === 'restaurante' ? 'var(--azul-fundo)' : 'transparent'}
          stroke={destaque === 'restaurante' ? 'var(--azul-claro)' : 'var(--borda)'}
          strokeDasharray="3 3"
        />
        <text x="322" y="230" textAnchor="middle" fontSize="8" fill="var(--texto-mais-apagado)">
          Restaurante
        </text>
      </g>
      <g {...tocavel('A', 'Bloco A')}>
        <path d="M41 208 H185 V226 H41 Z M69 179 H84 V208 H69 Z" fill={a.fill} stroke={a.stroke} strokeWidth="1.5" />
        <text x="113" y="220" textAnchor="middle" fontSize="11" fontWeight="700" fill={a.texto}>
          Bloco A
        </text>
      </g>
      <g {...tocavel('B', 'Bloco B')}>
        <rect x="203" y="128" width="142" height="23" rx="2" fill={b.fill} stroke={b.stroke} strokeWidth="1.5" />
        <text x="274" y="143" textAnchor="middle" fontSize="11" fontWeight="700" fill={b.texto}>
          Bloco B
        </text>
      </g>
      <rect x="192" y="204" width="24" height="9" rx="2" fill="var(--verde)" />
      {caminho && (
        <path d={caminho} fill="none" stroke="var(--azul-link)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 6" />
      )}
      <g {...tocavel('portaria', 'Portaria')}>
        <rect x="176" y="226" width="56" height="38" fill="transparent" />
        {destaque === 'portaria' && <circle cx="204" cy="237" r="9" fill="none" stroke="var(--verde)" strokeWidth="2" />}
        <circle cx="204" cy="237" r="4" fill="var(--verde)" />
        <text x="204" y="257" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--verde)">
          Portaria
        </text>
      </g>
      <text x="100" y="270" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)">
        Rua 19 de Novembro
      </text>
      <text x="300" y="270" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)">
        Rua 31 de Março
      </text>
      <text x="80" y="110" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)" transform="rotate(-53 80 110)">
        R. Joaquim da Silva
      </text>
    </svg>
  );
}

/** Sala clicável que abre o mapa. */
export function LinkSala({ sala, aula }: { sala: string | null | undefined; aula?: string }) {
  if (!sala) return null;
  const params = new URLSearchParams({ sala, ...(aula ? { aula } : {}) });
  return (
    <Link to={`/mapa?${params.toString()}`} className="link-sala" onClick={(e) => e.stopPropagation()} aria-label={`${sala}: ver onde fica`}>
      <Icone nome="mapa" tamanho={13} espessura={2} />
      {sala}
    </Link>
  );
}
