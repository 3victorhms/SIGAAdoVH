import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { lugarDaSala, nomeDoLugar, type RespostaInicio } from 'compartilhado';
import { useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { CAMPI, CAMPUS_PADRAO, CAMPUS_TODO, LUGARES, ORDEM_DOS_LUGARES, enquadrar, slugDoPonto, type Comodo, type Lugar, type Ponto } from '../campus';
import { Icone } from '../componentes/Icone';
import { Migalhas, Voltar } from '../componentes/Partes';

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
 * Mapa do campus. Tocar num prédio dá zoom nele, no próprio mapa, e mostra a planta de dentro
 * (por andar) e o que tem lá; "Campus todo" (ou voltar) tira o zoom. O prédio em foco fica no
 * endereço (?lugar=bloco-a). Com ?sala=, destaca o bloco da sala e o caminho desde a portaria.
 * Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024); as plantas
 * de dentro vêm de campus.ts (a do restaurante é do edital; blocos A e B ainda "em breve").
 */
export function Mapa() {
  const [busca, setBusca] = useSearchParams();
  const salas = useSalasDaSemana();
  const sala = busca.get('sala');
  const lugarSala = lugarDaSala(sala);
  const slugFoco = busca.get('lugar');
  const foco = slugFoco ? (LUGARES[slugFoco] ?? null) : null;
  const aula = busca.get('aula') ?? (sala ? salas.get(sala)?.join(', ') : null);
  const campus = CAMPI.find((c) => c.id === busca.get('campus')) ?? CAMPI.find((c) => c.id === CAMPUS_PADRAO)!;

  // Novo item no histórico: o "voltar" do celular tira o zoom.
  const focar = (p: Ponto) => setBusca({ lugar: slugDoPonto(p) });
  const tirarZoom = () => setBusca(sala ? { sala } : {});

  return (
    <main className="pagina" style={{ maxWidth: 760 }}>
      <Migalhas
        itens={
          foco
            ? [
                ['Início', '/'],
                ['Mapa do campus', '/mapa'],
                [foco.nome, null]
              ]
            : [
                ['Início', '/'],
                ['Mapa do campus', null]
              ]
        }
      />
      <Voltar soCelular />
      <div>
        <h1 className="titulo">{foco ? foco.nome : sala ? 'Onde fica' : 'Mapa do campus'}</h1>
        {foco && <p className="subtitulo">{foco.resumo}</p>}
      </div>

      {!foco && !sala && (
        <label className="campo-estrutura" style={{ maxWidth: 360 }}>
          <span className="rotulo-campo">Campus</span>
          <select
            className="seletor"
            value={campus.id}
            onChange={(e) => setBusca(e.target.value === CAMPUS_PADRAO ? {} : { campus: e.target.value }, { replace: true })}
          >
            {CAMPI.map((c) => (
              <option key={c.id} value={c.id}>
                {c.cidade}
                {c.pronto ? '' : ' (em breve)'}
              </option>
            ))}
          </select>
        </label>
      )}

      {!campus.pronto ? (
        <section className="cartao vazio-campus">
          <Icone nome="mapa" tamanho={28} />
          <h2>Campus {campus.cidade}: em breve</h2>
          <p className="apagado">
            Por enquanto só o mapa do campus Timóteo está pronto. Se você estuda em {campus.cidade} e conhece o campus, dá para ajudar a desenhar.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="botao" onClick={() => setBusca({}, { replace: true })}>
              Ver o de Timóteo
            </button>
            <Link to="/relatar" className="botao secundario">
              Quero ajudar
            </Link>
          </div>
        </section>
      ) : (
        <>
          {sala && !foco && (
            <section className="cartao destaque-sala" aria-live="polite">
              <p className="rotulo">{lugarSala ? nomeDoLugar(lugarSala) : 'Sala'}</p>
              <p style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{sala}</p>
              {aula && <p style={{ color: 'var(--texto-suave)', marginTop: 2 }}>{aula}</p>}
            </section>
          )}

          {!foco && salas.size > 1 && (
            <div className="fila-chips" role="group" aria-label="Suas salas nesta semana">
              {[...salas.keys()].map((s) => (
                <button key={s} type="button" className="chip" aria-pressed={s === sala} onClick={() => setBusca({ sala: s }, { replace: true })}>
                  {s.split(' · ').slice(0, 2).join(' · ')}
                </button>
              ))}
            </div>
          )}

          <MapaComZoom destaque={foco?.ponto ?? lugarSala} foco={foco} aoEscolher={focar} aoTirarZoom={tirarZoom} />

          {foco ? (
            <SobreOLugar lugar={foco} salas={salas} />
          ) : sala ? (
            <section className="cartao lista-mapa">
              <div className="item">
                <Icone nome="inicio" />
                <span className="item-corpo">{comoChegar(lugarSala, sala)}</span>
              </div>
              {lugarSala && (
                <button type="button" className="item clicavel" onClick={() => focar(lugarSala)}>
                  <Icone nome="busca" />
                  <span className="item-corpo item-titulo">Ver por dentro do {nomeDoLugar(lugarSala)}</span>
                  <Icone nome="direita" tamanho={18} />
                </button>
              )}
            </section>
          ) : (
            <ListaDeLugares salas={salas} aoEscolher={focar} />
          )}
        </>
      )}

      {campus.pronto && (
        <p className="apagado pequeno">
          {foco ? (
            <>Sabe de mais alguma coisa que tem aqui, ou viu algo errado? </>
          ) : (
            <>Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024). Viu algo errado? </>
          )}
          <Link to="/relatar">Conte para a gente</Link>.
        </p>
      )}
    </main>
  );
}

/** Endereço antigo (/mapa/bloco-a): abre o mapa já com o zoom no lugar. */
export function LugarDoCampus() {
  const { lugar = '' } = useParams();
  return <Navigate to={`/mapa?${new URLSearchParams({ lugar })}`} replace />;
}

function ListaDeLugares({ salas, aoEscolher }: { salas: Map<string, string[]>; aoEscolher: (p: Ponto) => void }) {
  return (
    <section aria-labelledby="titulo-lugares">
      <div className="secao-titulo">
        <h2 id="titulo-lugares">Lugares do campus</h2>
      </div>
      <div className="cartao compacto lista">
        {ORDEM_DOS_LUGARES.map((slug) => {
          const l = LUGARES[slug]!;
          const minhas = [...salas.keys()].filter((s) => lugarDaSala(s) === l.ponto).length;
          return (
            <button key={slug} type="button" className="item clicavel" onClick={() => aoEscolher(l.ponto)}>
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
            </button>
          );
        })}
      </div>
    </section>
  );
}

function SobreOLugar({ lugar, salas }: { lugar: Lugar; salas: Map<string, string[]> }) {
  const minhas = [...salas.entries()].filter(([s]) => lugarDaSala(s) === lugar.ponto);
  return (
    <>
      <section className="cartao lista-mapa">
        <div className="item">
          <Icone nome="inicio" />
          <span className="item-corpo">{comoChegar(lugar.ponto, null)}</span>
        </div>
        {(lugar.numeroDeAndares ?? lugar.andares.length) > 1 && (
          <div className="item">
            <Icone nome="andar" />
            <span className="item-corpo">
              <strong>{lugar.numeroDeAndares ?? lugar.andares.length} andares.</strong>{' '}
              {lugar.emBreve
                ? 'A planta de dentro (salas e andares) ainda vai ser mapeada.'
                : lugar.mapeado
                  ? ''
                  : 'A planta acima é um exemplo: em que andar fica cada sala ainda não foi mapeado.'}
            </span>
          </div>
        )}
      </section>

      <section aria-labelledby="titulo-tem">
        <div className="secao-titulo">
          <h2 id="titulo-tem">O que tem aqui</h2>
        </div>
        <div className="cartao compacto lista">
          {lugar.tem.map((t) => (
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
          {lugar.tem.length === 0 && minhas.length === 0 && <p className="vazio">Ainda não sabemos o que tem aqui.</p>}
        </div>
      </section>
    </>
  );
}

function comoChegar(lugar: Ponto | null, sala: string | null): string {
  if (lugar === 'B')
    return 'Entre pela portaria (Rua 19 de Novembro) e siga em frente pela rua interna, com o estacionamento à esquerda. O Bloco B fica logo à frente.';
  if (lugar === 'A') return 'Entre pela portaria (Rua 19 de Novembro) e vire à esquerda: o Bloco A fica ao longo da rua.';
  if (lugar === 'quadra') return 'Entre pela portaria e siga em frente até o fundo do terreno: o ginásio fica atrás do Bloco B.';
  if (lugar === 'bloco-c')
    return 'Entre pela portaria e siga em frente até o ginásio: o Bloco C está sendo construído do outro lado dele. Por dentro do ginásio, o vão entre as arquibancadas, onde ficam os bebedouros, dá passagem para lá.';
  if (lugar === 'estacionamento')
    return 'Carros entram pela pista ao lado da portaria e seguem pela rua interna: o estacionamento fica à esquerda. Entra-se pela pista de cima e sai-se pela de baixo.';
  if (lugar === 'area-descoberta')
    return 'Entre pela portaria, siga pela rua interna e vire à esquerda antes do Bloco B. A área descoberta fica depois do estacionamento, entre a cantina e a obra do Bloco C.';
  if (lugar === 'portaria')
    return 'Fica na Rua 19 de Novembro. Pedestres entram pela porta dentro da própria portaria, junto à guarita; carros e vans entram pela pista ao lado.';
  if (lugar === 'cantina') return 'Entre pela portaria, siga pela rua interna e vire à esquerda antes do Bloco B, passando pelo estacionamento.';
  if (lugar === 'gramado') return 'Logo depois da portaria, à direita da via de entrada. Vai até o Bloco B e o restaurante.';
  if (lugar === 'restaurante')
    return 'Vai ficar ao lado do Bloco B, no canto do terreno com a Rua 31 de Março, ligado ao passeio ao longo do bloco. Ainda não foi construído.';
  if (sala) return 'O quadro de horários não diz em que bloco fica esta sala. Pergunte na portaria ou a um colega.';
  return 'Escolha uma aula em Hoje ou no Horário para ver onde fica a sala.';
}

// ------------------------------------------------------------------------------ desenho

type Caixa = { x: number; y: number; w: number; h: number };

/** Anima o enquadramento (viewBox) até o alvo: o "zoom" do mapa. Sem animação com "reduzir movimento". */
function useCaixaAnimada(alvo: Caixa): Caixa {
  const [caixa, setCaixa] = useState(alvo);
  const atual = useRef(alvo);
  useEffect(() => {
    const de = atual.current;
    if (de.x === alvo.x && de.y === alvo.y && de.w === alvo.w && de.h === alvo.h) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      atual.current = alvo;
      setCaixa(alvo);
      return;
    }
    const inicio = performance.now();
    const duracao = 560;
    let id = 0;
    const passo = (t: number) => {
      const k = Math.min(1, (t - inicio) / duracao);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const c = { x: de.x + (alvo.x - de.x) * e, y: de.y + (alvo.y - de.y) * e, w: de.w + (alvo.w - de.w) * e, h: de.h + (alvo.h - de.h) * e };
      atual.current = c;
      setCaixa(c);
      if (k < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alvo.x, alvo.y, alvo.w, alvo.h]);
  return caixa;
}

function MapaComZoom({
  destaque,
  foco,
  aoEscolher,
  aoTirarZoom
}: {
  destaque: Ponto | null;
  foco: Lugar | null;
  aoEscolher: (p: Ponto) => void;
  aoTirarZoom: () => void;
}) {
  const [andar, setAndar] = useState(0);
  useEffect(() => setAndar(0), [foco]);
  const alvo = foco ? enquadrar(foco.caixa, foco.enquadramentoProprio) : CAMPUS_TODO;
  const caixa = useCaixaAnimada(alvo);
  const andares = foco?.andares ?? [];
  // Largura do desenho na tela: o texto da planta fica com ~12 px, no celular ou no computador.
  const moldura = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(340);
  useEffect(() => {
    const el = moldura.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => e && setLargura(e.contentRect.width));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  // Prédio em pé (enquadramento próprio): o desenho fica mais alto, até 72% da tela.
  const alturaMax = typeof window === 'undefined' ? 600 : window.innerHeight * 0.72;
  const fonte = 12 / Math.min(largura / alvo.w, alturaMax / alvo.h);

  return (
    <section className="cartao mapa-moldura" style={{ padding: 10 }}>
      <div ref={moldura}>
        <MapaCampus
          caixa={caixa}
          destaque={destaque}
          foco={foco}
          andar={andares[Math.min(andar, andares.length - 1)] ?? null}
          fonte={fonte}
          aoEscolher={aoEscolher}
        />
      </div>
      {foco ? (
        <>
          <button type="button" className="botao secundario mapa-controle mapa-sair" onClick={aoTirarZoom}>
            <Icone nome="esquerda" tamanho={16} /> Campus todo
          </button>
          {andares.length > 1 && (
            <div className="mapa-controle mapa-andares" role="group" aria-label="Andar">
              {andares.map((a, i) => (
                <button key={a.nome} type="button" className="chip" aria-pressed={i === andar} onClick={() => setAndar(i)}>
                  {a.nome}
                </button>
              ))}
            </div>
          )}
          {(foco.nota || foco.emBreve || (!foco.mapeado && foco.andares.length > 0)) && (
            <p className="pequeno mapa-exemplo">
              {foco.nota ??
                (foco.emBreve ? 'A planta de dentro deste prédio ainda vai ser mapeada.' : 'Planta de exemplo: a posição das salas ainda não foi mapeada.')}
            </p>
          )}
        </>
      ) : (
        <p className="apagado pequeno" style={{ margin: '6px 6px 2px' }}>
          Toque num prédio para ver por dentro.
        </p>
      )}
    </section>
  );
}

/** Caminho tracejado da portaria até cada lugar, pela rua interna. */
const CAMINHOS: Partial<Record<Ponto, string>> = {
  B: 'M204 233 V160 H230 V153',
  A: 'M200 233 V218 H186',
  quadra: 'M204 233 V160 H200 V115 H251 V102',
  cantina: 'M204 233 V160 H127',
  restaurante: 'M204 233 V191 H308',
  gramado: 'M204 233 V205 H224'
};

/**
 * Desenho simplificado da planta de implantação (prédios, ruas e portaria). Com `foco`, os outros
 * lugares e os nomes das ruas somem e aparece a planta de dentro do prédio (o andar escolhido).
 */
export function MapaCampus({
  caixa = CAMPUS_TODO,
  destaque,
  foco = null,
  andar = null,
  fonte = 4,
  aoEscolher
}: {
  caixa?: Caixa;
  destaque: Ponto | null;
  foco?: Lugar | null;
  andar?: { nome: string; comodos: Comodo[] } | null;
  /** Tamanho do texto da planta, em unidades do desenho. */
  fonte?: number;
  aoEscolher?: (p: Ponto) => void;
}) {
  const cor = (p: Ponto) =>
    destaque === p && !foco
      ? { fill: 'var(--azul-botao)', stroke: 'var(--azul-claro)', texto: '#fff' }
      : { fill: 'var(--mapa-sem-registro)', stroke: foco?.ponto === p ? 'var(--azul-claro)' : 'var(--borda)', texto: 'var(--texto-apagado)' };
  const tocavel = (p: Ponto, nome: string) =>
    aoEscolher && foco?.ponto !== p
      ? {
          role: 'button',
          tabIndex: 0,
          'aria-label': `${nome}: ver por dentro`,
          className: `mapa-tocavel${foco ? ' mapa-fundo' : ''}`,
          onClick: () => aoEscolher(p),
          onKeyDown: (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              aoEscolher(p);
            }
          }
        }
      : { className: foco && foco.ponto !== p ? 'mapa-fundo' : undefined };
  const fino = { vectorEffect: 'non-scaling-stroke' as const };
  const a = cor('A');
  const b = cor('B');
  const g = cor('quadra');
  const c = cor('cantina');
  const caminho = destaque && !foco ? CAMINHOS[destaque] : null;
  const rotulos = foco ? 'mapa-rotulo some' : 'mapa-rotulo';
  const descricao = foco
    ? `${foco.emBreve ? 'Zoom no' : foco.mapeado ? 'Planta do' : 'Planta de exemplo do'} ${foco.nome}${andar && foco.andares.length > 1 ? `, ${andar.nome}` : ''}`
    : destaque
      ? `Mapa do campus com ${LUGARES[slugDoPonto(destaque)]!.nome} em destaque${caminho ? ' e o caminho a partir da portaria' : ''}`
      : 'Mapa do campus';
  return (
    <svg
      viewBox={`${caixa.x} ${caixa.y} ${caixa.w} ${caixa.h}`}
      role={aoEscolher ? 'group' : 'img'}
      aria-label={descricao}
      style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${caixa.w} / ${caixa.h}`, maxHeight: '72vh' }}
    >
      <polygon points="10,239 182,10 294,10 294,109 351,109 351,239" fill="var(--superficie-2)" stroke="var(--borda)" strokeWidth="1.5" {...fino} />
      <g {...tocavel('estacionamento', 'Estacionamento')}>
        <rect
          x="86"
          y="167"
          width="109"
          height="37"
          rx="4"
          fill={destaque === 'estacionamento' && !foco ? 'var(--azul-fundo)' : 'transparent'}
          stroke={destaque === 'estacionamento' ? 'var(--azul-claro)' : 'var(--borda)'}
          strokeDasharray="4 3"
          {...fino}
        />
        <text x="140" y="189" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)" className={rotulos}>
          Estacionamento
        </text>
      </g>
      <g {...tocavel('area-descoberta', 'Área descoberta')}>
        {/* Área de toque maior que o desenho, que é pequeno. */}
        {!foco && <rect x="156" y="112" width="28" height="30" fill="transparent" />}
        <rect
          x="163"
          y="122"
          width="14"
          height="15"
          rx="1"
          fill={destaque === 'area-descoberta' && !foco ? 'var(--azul-fundo)' : 'transparent'}
          stroke={destaque === 'area-descoberta' ? 'var(--azul-claro)' : 'var(--borda)'}
          strokeDasharray="2 2"
          {...fino}
        />
        <text x="170" y="117" textAnchor="middle" fontSize="7" fill="var(--texto-mais-apagado)" className={rotulos}>
          Mesas
        </text>
      </g>
      <g {...tocavel('gramado', 'Gramado')}>
        <rect
          x="224"
          y="161"
          width="83"
          height="77"
          rx="2"
          fill="var(--verde-fundo)"
          stroke={foco?.ponto === 'gramado' ? 'var(--azul-claro)' : 'none'}
          {...fino}
        />
        <text x="266" y="203" textAnchor="middle" fontSize="9" fill="var(--verde)" className={rotulos}>
          Gramado
        </text>
      </g>
      <g {...tocavel('bloco-c', 'Bloco C')}>
        <rect
          x="162"
          y="44"
          width="58"
          height="50"
          rx="2"
          fill={destaque === 'bloco-c' ? 'var(--azul-fundo)' : 'transparent'}
          stroke={destaque === 'bloco-c' ? 'var(--azul-claro)' : 'var(--borda)'}
          strokeDasharray="3 3"
          {...fino}
        />
        <text x="191" y="67" textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--texto-apagado)" className={rotulos}>
          Bloco C
        </text>
        <text x="191" y="78" textAnchor="middle" fontSize="7.5" fill="var(--texto-mais-apagado)" className={rotulos}>
          em obras
        </text>
      </g>
      <g {...tocavel('quadra', 'Ginásio')}>
        <rect x="228" y="41" width="47" height="60" rx="3" fill={g.fill} stroke={g.stroke} strokeWidth="1.5" {...fino} />
        <text x="251" y="74" textAnchor="middle" fontSize="9" fontWeight="600" fill={g.texto} className={rotulos}>
          Ginásio
        </text>
      </g>
      <g {...tocavel('cantina', 'Cantina')}>
        {/* Área de toque maior que o desenho, que é pequeno. */}
        {!foco && <rect x="98" y="128" width="42" height="32" fill="transparent" />}
        <rect x="112" y="145" width="13" height="10" rx="1" fill={c.fill} stroke={c.stroke} {...fino} />
        <text x="118" y="139" textAnchor="middle" fontSize="9" fill={destaque === 'cantina' ? 'var(--azul-claro)' : 'var(--texto-apagado)'} className={rotulos}>
          Cantina
        </text>
      </g>
      <g {...tocavel('restaurante', 'Restaurante')}>
        <rect
          x="310"
          y="167"
          width="24"
          height="48"
          rx="2"
          fill={destaque === 'restaurante' ? 'var(--azul-fundo)' : 'transparent'}
          stroke={destaque === 'restaurante' ? 'var(--azul-claro)' : 'var(--borda)'}
          strokeDasharray="3 3"
          {...fino}
        />
        <text x="322" y="230" textAnchor="middle" fontSize="8" fill="var(--texto-mais-apagado)" className={rotulos}>
          Restaurante
        </text>
      </g>
      <g {...tocavel('A', 'Bloco A')}>
        <path d="M41 208 H185 V226 H41 Z M69 179 H84 V208 H69 Z" fill={a.fill} stroke={a.stroke} strokeWidth="1.5" {...fino} />
        <text x="113" y="220" textAnchor="middle" fontSize="11" fontWeight="700" fill={a.texto} className={rotulos}>
          Bloco A
        </text>
      </g>
      <g {...tocavel('B', 'Bloco B')}>
        <rect x="203" y="128" width="142" height="23" rx="2" fill={b.fill} stroke={b.stroke} strokeWidth="1.5" {...fino} />
        <text x="274" y="143" textAnchor="middle" fontSize="11" fontWeight="700" fill={b.texto} className={rotulos}>
          Bloco B
        </text>
      </g>
      {caminho && (
        <path d={caminho} fill="none" stroke="var(--azul-link)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 6" />
      )}
      <g {...tocavel('portaria', 'Portaria')}>
        {!foco && <rect x="176" y="226" width="56" height="38" fill="transparent" />}
        {destaque === 'portaria' && !foco && <circle cx="204" cy="237" r="9" fill="none" stroke="var(--verde)" strokeWidth="2" />}
        {foco?.ponto !== 'portaria' && <circle cx="204" cy="237" r="4" fill="var(--verde)" />}
        <text x="204" y="257" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--verde)" className={rotulos}>
          Portaria
        </text>
      </g>
      <text x="100" y="270" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)" className={rotulos}>
        Rua 19 de Novembro
      </text>
      <text x="300" y="270" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)" className={rotulos}>
        Rua 31 de Março
      </text>
      <text x="80" y="110" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)" transform="rotate(-53 80 110)" className={rotulos}>
        R. Joaquim da Silva
      </text>

      {foco && <Planta key={`${foco.nome}-${andar?.nome}`} lugar={foco} comodos={andar?.comodos ?? []} fonte={fonte} aoEscolher={aoEscolher} />}
    </svg>
  );
}

const COR_DO_COMODO: Record<NonNullable<Comodo['tipo']>, string> = {
  sala: 'var(--superficie)',
  lab: 'var(--azul-fundo)',
  banheiro: 'var(--superficie-2)',
  escada: 'var(--mapa-sem-registro)',
  apoio: 'var(--verde-fundo)',
  quadra: 'var(--verde-fundo)',
  corredor: 'var(--fundo)',
  passeio: 'var(--mapa-sem-registro)',
  jardim: 'var(--verde-fundo)',
  acesso: 'var(--laranja-fundo)',
  predio: 'var(--azul-fundo)',
  rotulo: 'none',
  cozinha: 'var(--laranja-fundo)',
  balcao: 'var(--azul-fundo)',
  mesa: 'var(--superficie-2)',
  mesaDePedra: 'none'
};

/** Planta de dentro do prédio em foco: os cômodos do andar, com nome. Entra depois do zoom. */
function Planta({ lugar, comodos, fonte, aoEscolher }: { lugar: Lugar; comodos: Comodo[]; fonte: number; aoEscolher?: (p: Ponto) => void }) {
  // Cômodo que leva a outro lugar (ex.: a obra do Bloco C no zoom do ginásio): tocável como os prédios. Só o
  // primeiro cômodo de cada destino entra na ordem do teclado; os outros respondem só ao toque.
  const levaPara = (c: Comodo, comFoco: boolean) => {
    const destino = c.leva;
    if (!destino || !aoEscolher) return {};
    return {
      className: 'mapa-tocavel',
      onClick: () => aoEscolher(destino),
      ...(comFoco
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `${LUGARES[slugDoPonto(destino)]!.nome}: ver no mapa`,
            onKeyDown: (e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                aoEscolher(destino);
              }
            }
          }
        : {})
    };
  };
  // Cômodo pequeno: a letra diminui para caber na altura e para a palavra mais longa caber na largura.
  // Nome escrito de lado: a largura do texto é a altura do cômodo.
  const largura = (c: Comodo) => (c.vertical ? c.h : c.w);
  const altura = (c: Comodo) => (c.vertical ? c.w : c.h);
  const tamanho = (c: Comodo) => {
    const palavra = Math.max(...c.nome.split(' ').map((p) => p.length), 1);
    return Math.min(c.tipo === 'corredor' ? fonte * 0.85 : fonte, altura(c) * 0.42, (largura(c) * 0.92) / (palavra * 0.56));
  };
  const f = fonte;
  // Aviso no lugar da planta: prédio em obras (com ou sem cômodos em volta), ou planta ainda sem dados.
  const { x, y, w, h } = lugar.caixa;
  const [px, py] = lugar.emObras ?? lugar.emBreve ?? [x + w / 2, y + h / 2];
  const aviso = (lugar.emObras || comodos.length === 0) && (
    <text x={px} y={py} textAnchor="middle" dominantBaseline="central" fontSize={f * 1.2} fontWeight={600} fill="var(--texto-suave)">
      {lugar.emObras ? 'Em obras' : lugar.emBreve ? 'Planta em breve' : 'Em projeto'}
    </text>
  );
  if (comodos.length === 0) return <g className="planta">{aviso}</g>;
  return (
    <g className="planta">
      {comodos.map((c, i) => (
        <g key={i} {...levaPara(c, c.tipo !== 'rotulo' && comodos.find((o) => o.leva === c.leva && o.tipo !== 'rotulo') === c)}>
          {c.tipo === 'mesaDePedra' && (
            // Mesinha de pedra redonda, com a roda de bancos em volta (tracejada).
            <g>
              <circle
                cx={c.x + c.w / 2}
                cy={c.y + c.h / 2}
                r={Math.min(c.w, c.h) / 2}
                fill="none"
                stroke="var(--laranja)"
                strokeWidth="1.5"
                strokeDasharray="2.5 2.5"
                vectorEffect="non-scaling-stroke"
              />
              <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r={Math.min(c.w, c.h) * 0.3} fill="var(--laranja)" />
            </g>
          )}
          {c.tipo !== 'rotulo' && c.tipo !== 'mesaDePedra' && (
            <rect
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              fill={COR_DO_COMODO[c.tipo ?? 'sala']}
              stroke={c.tipo === 'jardim' || c.tipo === 'passeio' ? 'none' : c.tipo === 'predio' ? 'var(--azul-claro)' : 'var(--borda)'}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {c.tipo === 'quadra' && (
            <g stroke="var(--verde)" fill="none" opacity={0.6}>
              <line x1={c.x} y1={c.y + c.h / 2} x2={c.x + c.w} y2={c.y + c.h / 2} vectorEffect="non-scaling-stroke" />
              <circle cx={c.x + c.w / 2} cy={c.y + c.h / 2} r={Math.min(c.w, c.h) / 6} vectorEffect="non-scaling-stroke" />
            </g>
          )}
        </g>
      ))}
      {aviso}
      {/* Nomes depois de todos os desenhos, para nenhuma mesa ou cômodo vizinho cobrir um nome. */}
      {comodos.map((c, i) => (
        <g key={`t${i}`} {...levaPara(c, false)}>
          {c.nome && (c.tipo !== 'corredor' || altura(c) > f * 1.4) && (
            <text
              x={c.rotulo?.[0] ?? c.x + c.w / 2}
              y={c.rotulo?.[1] ?? c.y + c.h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              transform={c.vertical ? `rotate(-90 ${c.x + c.w / 2} ${c.y + c.h / 2})` : undefined}
              fontSize={tamanho(c)}
              // Contorno da cor do cômodo: o nome continua legível quando passa por cima de mesas.
              stroke={c.tipo === 'rotulo' ? undefined : COR_DO_COMODO[c.tipo ?? 'sala']}
              strokeWidth={tamanho(c) * 0.3}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontWeight={c.tipo === 'apoio' ? 700 : 500}
              fill={
                c.tipo === 'corredor'
                  ? 'var(--texto-mais-apagado)'
                  : c.tipo === 'apoio'
                    ? 'var(--verde)'
                    : c.tipo === 'rotulo' || c.tipo === 'cozinha'
                      ? 'var(--laranja-texto)'
                      : c.tipo === 'predio'
                        ? 'var(--azul-claro)'
                        : 'var(--texto-suave)'
              }
            >
              {quebrar(c.nome, largura(c), tamanho(c)).map((linha, j, todas) => (
                <tspan key={j} x={c.rotulo?.[0] ?? c.x + c.w / 2} dy={j === 0 ? `${-(todas.length - 1) * 0.6}em` : '1.2em'}>
                  {linha}
                </tspan>
              ))}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

/** Quebra o nome em linhas que caibam na largura do cômodo (estimativa pelo tamanho da letra). */
function quebrar(nome: string, largura: number, fonte: number): string[] {
  const cabe = Math.max(1, Math.floor((largura * 0.9) / (fonte * 0.56)));
  const linhas: string[] = [];
  for (const palavra of nome.split(' ')) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && `${ultima} ${palavra}`.length <= cabe) linhas[linhas.length - 1] = `${ultima} ${palavra}`;
    else linhas.push(palavra);
  }
  return linhas;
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
