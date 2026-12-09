import { useState } from 'react';
import { MEDIA_APROVACAO, VALOR_BIMESTRES, entradaDoBimestre, formatarNota, separarNotas, simular, type GrupoNotas } from 'compartilhado';

type Modo = 'bimestre' | 'soma';
interface Barra {
  /** Altura de 0 a 1. */
  altura: number;
  rotulo: string;
  tipo: 'acima' | 'abaixo' | 'parcial' | 'previsto' | 'vazio';
}

/**
 * Gráfico de notas da turma: quanto tirou em cada bimestre (do que ele valia) ou os pontos
 * somados ao longo do ano, com a linha dos 60 e o que falta, tracejado.
 */
export function GraficoNotas({ grupos }: { grupos: GrupoNotas[] }) {
  const [modo, setModo] = useState<Modo>('bimestre');
  const { bimestres } = separarNotas(grupos);
  const entradas = VALOR_BIMESTRES.map((_, i) => entradaDoBimestre(bimestres[i] ?? null));
  if (entradas.every((e) => e === null)) return null;
  const s = simular(entradas);
  const necessario = s.situacao === 'possivel' ? s.aproveitamentoNecessario : null;

  const barras: Barra[] =
    modo === 'bimestre'
      ? entradas.map((e, i) => {
          const valor = VALOR_BIMESTRES[i]!;
          if (typeof e === 'number')
            return { altura: e / valor, rotulo: `${formatarNota(e)}/${valor}`, tipo: e / valor >= MEDIA_APROVACAO / 100 ? 'acima' : 'abaixo' };
          if (e) return { altura: e.obtido / valor, rotulo: `${formatarNota(e.obtido)} de ${formatarNota(e.lancado)}`, tipo: 'parcial' };
          return necessario !== null
            ? { altura: necessario, rotulo: `precisa ${Math.round(necessario * 100)}%`, tipo: 'previsto' }
            : { altura: 0, rotulo: '—', tipo: 'vazio' };
        })
      : somar(entradas, s.falta, s.emAberto, s.situacao === 'possivel');

  const descricao =
    modo === 'bimestre'
      ? `Notas por bimestre: ${barras.map((b, i) => `${i + 1}º ${b.rotulo}`).join(', ')}. A linha marca 60%.`
      : `Pontos somados: ${barras.map((b, i) => `${i + 1}º ${b.rotulo}`).join(', ')}. A linha marca 60 pontos.`;

  return (
    <div className="grafico-notas">
      <div className="segmentos" role="group" aria-label="Como ver o gráfico">
        <button type="button" aria-pressed={modo === 'bimestre'} onClick={() => setModo('bimestre')}>
          Por bimestre
        </button>
        <button type="button" aria-pressed={modo === 'soma'} onClick={() => setModo('soma')}>
          Somando
        </button>
      </div>
      <div className="grafico-area" role="img" aria-label={descricao}>
        <span className="grafico-linha" style={{ bottom: `${MEDIA_APROVACAO}%` }}>
          <span>{modo === 'bimestre' ? '60%' : '60'}</span>
        </span>
        {barras.map((b, i) => (
          <div key={i} className="grafico-coluna">
            <span className={`grafico-rotulo ${b.tipo}`}>{b.rotulo}</span>
            <span className={`grafico-barra ${b.tipo}`} style={{ height: `${Math.min(1, Math.max(0, b.altura)) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="grafico-eixo" aria-hidden="true">
        {VALOR_BIMESTRES.map((v, i) => (
          <span key={i}>
            {i + 1}º bim · {v}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Pontos acumulados; nos bimestres sem nota, o caminho até 60 dividido pelo que cada um vale. */
function somar(entradas: ReturnType<typeof entradaDoBimestre>[], falta: number, emAberto: number, possivel: boolean): Barra[] {
  let soma = 0;
  let previsto = 0;
  return entradas.map((e, i) => {
    const valor = VALOR_BIMESTRES[i]!;
    if (typeof e === 'number') soma += e;
    else if (e) soma += e.obtido;
    if (e === null || typeof e === 'object') {
      const aberto = e === null ? valor : valor - e.lancado;
      if (possivel && emAberto > 0) previsto += (falta * aberto) / emAberto;
    }
    if (e === null) {
      return possivel
        ? { altura: (soma + previsto) / 100, rotulo: formatarNota(soma + previsto), tipo: 'previsto' as const }
        : { altura: soma / 100, rotulo: formatarNota(soma), tipo: 'vazio' as const };
    }
    // Somando, ficar abaixo de 60 no meio do ano é normal: só a cor de "parcial" muda.
    return { altura: soma / 100, rotulo: formatarNota(soma), tipo: typeof e === 'object' ? ('parcial' as const) : ('acima' as const) };
  });
}
