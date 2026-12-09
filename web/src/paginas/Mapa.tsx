import { Link, useNavigate, useSearchParams } from 'react-router';
import { lugarDaSala, nomeDoLugar, type LugarCampus, type RespostaInicio } from 'compartilhado';
import { useDados } from '../dados';
import { aplicarAjustes, useAjustes } from '../ajustes';
import { Icone } from '../componentes/Icone';
import { Migalhas } from '../componentes/Partes';

/**
 * "Onde fica": mapa do campus com o bloco da sala em destaque e o caminho desde a portaria.
 * Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024). A posição das
 * salas dentro dos blocos e o andar ainda não estão no mapa.
 */
export function Mapa() {
  const [busca, setBusca] = useSearchParams();
  const navegar = useNavigate();
  const { dados } = useDados<RespostaInicio>('/inicio');
  const ajustes = useAjustes();
  const sala = busca.get('sala');
  const lugar = lugarDaSala(sala);

  // Salas da semana do aluno, para trocar sem voltar.
  const salas = new Map<string, string>();
  for (const t of aplicarAjustes(dados?.turmas ?? [], ajustes, dados?.horarios))
    for (const f of t.faixas) if (f.sala && !salas.has(f.sala)) salas.set(f.sala, t.nome);
  const aula = busca.get('aula') ?? (sala ? salas.get(sala) : null);

  return (
    <main className="pagina" style={{ maxWidth: 720 }}>
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Onde fica', null]
        ]}
      />
      <button type="button" className="link-botao so-celular" onClick={() => navegar(-1)} style={{ minHeight: 44 }}>
        <Icone nome="esquerda" /> Voltar
      </button>
      <h1 className="titulo">Onde fica</h1>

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
        <MapaCampus lugar={lugar} />
      </section>

      <section className="cartao lista-mapa">
        <div className="item">
          <Icone nome="inicio" />
          <span className="item-corpo">{comoChegar(lugar, sala)}</span>
        </div>
        {lugar && lugar !== 'quadra' && (
          <div className="item">
            <Icone nome="horario" />
            <span className="item-corpo">
              <strong>Andar:</strong> ainda não sabemos · o {nomeDoLugar(lugar)} tem 2 andares
            </span>
          </div>
        )}
      </section>
      <p className="apagado pequeno">
        Prédios desenhados a partir da planta de implantação do campus (CEFET-MG, 2024). O restaurante ainda é projeto. Viu algo errado?{' '}
        <Link to="/relatar">Avise aqui</Link>.
      </p>
    </main>
  );
}

function comoChegar(lugar: LugarCampus | null, sala: string | null): string {
  if (lugar === 'B')
    return 'Entre pela portaria (Rua 19 de Novembro) e siga em frente pela rua interna, com o estacionamento à esquerda. O Bloco B fica logo à frente.';
  if (lugar === 'A') return 'Entre pela portaria (Rua 19 de Novembro) e vire à esquerda: o Bloco A fica ao longo da rua.';
  if (lugar === 'quadra') return 'Entre pela portaria e siga em frente até o fundo do terreno: o ginásio fica atrás do Bloco B.';
  if (sala) return 'O quadro de horários não diz em que bloco fica esta sala. Pergunte na portaria ou a um colega.';
  return 'Escolha uma aula em Hoje ou no Horário para ver onde fica a sala.';
}

/** Desenho simplificado da planta de implantação (prédios, ruas e portaria). */
export function MapaCampus({ lugar }: { lugar: LugarCampus | null }) {
  const cor = (l: LugarCampus) =>
    lugar === l
      ? { fill: 'var(--azul-botao)', stroke: 'var(--azul-claro)', texto: '#fff' }
      : { fill: 'var(--mapa-sem-registro)', stroke: 'var(--borda)', texto: 'var(--texto-apagado)' };
  const a = cor('A');
  const b = cor('B');
  const g = cor('quadra');
  const caminho =
    lugar === 'B' ? 'M204 233 V160 H230 V153' : lugar === 'A' ? 'M200 233 V218 H186' : lugar === 'quadra' ? 'M204 233 V160 H200 V115 H251 V102' : null;
  const descricao = lugar ? `Mapa do campus com o ${nomeDoLugar(lugar)} em destaque e o caminho a partir da portaria` : 'Mapa do campus';
  return (
    <svg viewBox="0 0 358 276" role="img" aria-label={descricao} style={{ display: 'block', width: '100%', height: 'auto' }}>
      <polygon points="10,239 182,10 294,10 294,109 351,109 351,239" fill="var(--superficie-2)" stroke="var(--borda)" strokeWidth="1.5" />
      <rect x="86" y="167" width="109" height="37" rx="4" fill="none" stroke="var(--borda)" strokeDasharray="4 3" />
      <text x="140" y="189" textAnchor="middle" fontSize="9" fill="var(--texto-mais-apagado)">
        Estacionamento
      </text>
      <rect x="228" y="41" width="47" height="60" rx="3" fill={g.fill} stroke={g.stroke} strokeWidth="1.5" />
      <text x="251" y="74" textAnchor="middle" fontSize="9" fontWeight="600" fill={g.texto}>
        Ginásio
      </text>
      <rect x="112" y="145" width="13" height="10" rx="2" fill="var(--mapa-sem-registro)" stroke="var(--borda)" />
      <text x="118" y="139" textAnchor="middle" fontSize="9" fill="var(--texto-apagado)">
        Cantina
      </text>
      <rect x="310" y="167" width="24" height="48" rx="3" fill="none" stroke="var(--borda)" strokeDasharray="3 3" />
      <text x="322" y="230" textAnchor="middle" fontSize="8" fill="var(--texto-mais-apagado)">
        Restaurante
      </text>
      <path d="M41 208 H185 V226 H41 Z M69 179 H84 V208 H69 Z" fill={a.fill} stroke={a.stroke} strokeWidth="1.5" />
      <text x="113" y="220" textAnchor="middle" fontSize="11" fontWeight="700" fill={a.texto}>
        Bloco A
      </text>
      <rect x="203" y="128" width="142" height="23" rx="2" fill={b.fill} stroke={b.stroke} strokeWidth="1.5" />
      <text x="274" y="143" textAnchor="middle" fontSize="11" fontWeight="700" fill={b.texto}>
        Bloco B
      </text>
      <rect x="192" y="204" width="24" height="9" rx="2" fill="var(--verde)" />
      {caminho && (
        <path d={caminho} fill="none" stroke="var(--azul-link)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 6" />
      )}
      <circle cx="204" cy="237" r="4" fill="var(--verde)" />
      <text x="204" y="257" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--verde)">
        Portaria
      </text>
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
