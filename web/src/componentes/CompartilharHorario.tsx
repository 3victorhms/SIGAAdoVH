import { useEffect, useRef, useState } from 'react';
import { SIGLA_DIA, type TabelaHorarios } from 'compartilhado';
import type { Cartao, LinhaGrade } from '../paginas/Horario';
import { Icone } from './Icone';

type Tema = 'escuro' | 'claro';
type Formato = 'story' | 'quadrado';

const CORES = ['#3f78b0', '#b8741c', '#3f8f63', '#8a5db3', '#b44e6c', '#2f8a93', '#9c7337', '#5a6fc4', '#c0553b', '#4a8a4f'];
const TEMAS = {
  escuro: { fundo: '#0f1117', texto: '#ffffff', apagado: '#8891aa', vazio: '#1a1f2e' },
  claro: { fundo: '#f4f6fa', texto: '#141821', apagado: '#5b6478', vazio: '#e3e7ef' }
} as const;
const DIAS = [2, 3, 4, 5, 6] as const;

/** Mesma matéria, mesma cor (pelo nome), para a imagem ficar fácil de ler. */
function corDaMateria(nome: string): string {
  let h = 0;
  for (const c of nome) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length]!;
}

/** Quebra o texto em linhas que cabem em `largura`, no máximo `max` linhas (a última com "…"). */
function quebrar(ctx: CanvasRenderingContext2D, texto: string, largura: number, max: number): string[] {
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(/\s+/)) {
    const teste = atual ? `${atual} ${palavra}` : palavra;
    if (ctx.measureText(teste).width <= largura || !atual) atual = teste;
    else {
      linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  if (linhas.length <= max) return linhas;
  const cortadas = linhas.slice(0, max);
  let ultima = cortadas[max - 1]!;
  while (ultima && ctx.measureText(`${ultima}…`).width > largura) ultima = ultima.slice(0, -1);
  cortadas[max - 1] = `${ultima.trimEnd()}…`;
  return cortadas;
}

export interface DadosDaImagem {
  linhas: LinhaGrade[];
  cartoes: Cartao[];
  tabela: TabelaHorarios;
  subtitulo: string;
}

/** Desenha a semana numa imagem 1080×1920 (story) ou 1080×1080 (quadrado). Tudo no aparelho. */
export function desenharHorario(canvas: HTMLCanvasElement, d: DadosDaImagem, tema: Tema, formato: Formato, salas: boolean) {
  const W = 1080;
  const H = formato === 'story' ? 1920 : 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const c = TEMAS[tema];
  const fonte = (peso: number, px: number) => `${peso} ${px}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, system-ui, sans-serif`;
  const pad = formato === 'story' ? 72 : 52;

  ctx.fillStyle = c.fundo;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = c.texto;
  ctx.font = fonte(700, formato === 'story' ? 64 : 48);
  const yTitulo = pad + (formato === 'story' ? 60 : 44);
  ctx.fillText('Meu horário', pad, yTitulo);
  ctx.fillStyle = c.apagado;
  ctx.font = fonte(500, formato === 'story' ? 32 : 26);
  ctx.fillText(d.subtitulo, pad, yTitulo + (formato === 'story' ? 50 : 40));

  const topo = yTitulo + (formato === 'story' ? 110 : 80);
  const rodape = formato === 'story' ? 70 : 50;
  const colHora = formato === 'story' ? 96 : 84;
  const gap = 8;
  const colW = (W - 2 * pad - colHora - 4 * gap) / 5;
  const cabecalho = 44;

  ctx.font = fonte(700, 26);
  ctx.textAlign = 'center';
  DIAS.forEach((dia, i) => {
    ctx.fillStyle = c.apagado;
    ctx.fillText(SIGLA_DIA[dia], pad + colHora + i * (colW + gap) + colW / 2, topo + 30);
  });
  ctx.textAlign = 'left';

  const nAulas = d.linhas.filter((l) => l.tipo === 'aula').length || 1;
  const nPausas = d.linhas.length - nAulas;
  const alturaUtil = H - pad - rodape - (topo + cabecalho);
  const rowH = alturaUtil / (nAulas + 0.3 * nPausas);
  const pausaH = rowH * 0.3;
  const yLinha: number[] = [];
  let y = topo + cabecalho;
  for (const l of d.linhas) {
    yLinha.push(y);
    y += l.tipo === 'aula' ? rowH : pausaH;
  }

  // Horas e casas vazias.
  d.linhas.forEach((l, i) => {
    if (l.tipo !== 'aula') return;
    ctx.fillStyle = c.apagado;
    ctx.font = fonte(600, Math.min(24, rowH * 0.3));
    ctx.fillText((d.tabela[l.codigo]?.[0] ?? l.codigo).replace(/^0/, ''), pad, yLinha[i]! + Math.min(30, rowH * 0.42));
    DIAS.forEach((_, j) => {
      ctx.fillStyle = c.vazio;
      ctx.beginPath();
      ctx.roundRect(pad + colHora + j * (colW + gap), yLinha[i]! + 3, colW, rowH - 6, 12);
      ctx.fill();
    });
  });

  // Aulas.
  for (const a of d.cartoes) {
    const largura = colW / a.lados - (a.lados > 1 ? 4 : 0);
    const x = pad + colHora + a.coluna * (colW + gap) + a.faixaLado * (colW / a.lados);
    const y1 = yLinha[a.linhaInicio]! + 3;
    const y2 = yLinha[a.linhaFim]! + rowH - 3;
    const h = y2 - y1;
    ctx.fillStyle = corDaMateria(a.turma.nome);
    ctx.beginPath();
    ctx.roundRect(x, y1, largura, h, 12);
    ctx.fill();

    const sala = salas ? a.faixa.sala : null;
    const salaPx = Math.min(20, h * 0.18);
    const espaco = h - 20 - (sala ? salaPx * 1.3 : 0);
    let px = Math.min(28, rowH * 0.3);
    let linhas: string[] = [];
    // Diminui a letra até o nome caber (no mínimo 15 px; depois corta com "…").
    // O nome sem o " — 3ª série" do fim, que se repete em todas as matérias do ano.
    const nome = a.turma.nome.replace(/\s*[—–-]\s*\d+[ªaº°]?\s*(série|ano)\s*$/i, '');
    for (; px >= 15; px -= 1) {
      ctx.font = fonte(700, px);
      const max = Math.max(1, Math.floor(espaco / (px * 1.15)));
      linhas = quebrar(ctx, nome, largura - 16, max);
      if (!linhas.at(-1)!.endsWith('…') && linhas.every((l) => ctx.measureText(l).width <= largura - 16)) break;
    }
    // Palavra que nem na letra mínima cabe: corta com "…".
    linhas = linhas.map((l) => {
      let t = l;
      while (t.length > 1 && ctx.measureText(t).width > largura - 16) t = t.slice(0, -2) + '…';
      return t;
    });
    ctx.fillStyle = '#ffffff';
    linhas.forEach((t, k) => ctx.fillText(t, x + 8, y1 + 10 + px + k * px * 1.15));
    if (sala) {
      ctx.font = fonte(500, salaPx);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(quebrar(ctx, sala, largura - 16, 1)[0]!, x + 8, y2 - 10);
    }
  }

  ctx.fillStyle = c.apagado;
  ctx.font = fonte(500, 24);
  ctx.fillText('feito no SIGAA do VH', pad, H - pad + 6);
}

/** Janela de compartilhar: prévia da imagem, tema, formato, salas; compartilhar ou salvar. */
export function CompartilharHorario({ dados, aoFechar }: { dados: DadosDaImagem; aoFechar: () => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const [tema, setTema] = useState<Tema>(() => (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro'));
  const [formato, setFormato] = useState<Formato>('story');
  const [salas, setSalas] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (tela.current) desenharHorario(tela.current, dados, tema, formato, salas);
  }, [dados, tema, formato, salas]);

  useEffect(() => {
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aoFechar]);

  const imagem = () =>
    new Promise<File | null>(
      (ok) => tela.current?.toBlob((b) => ok(b ? new File([b], 'meu-horario.png', { type: 'image/png' }) : null), 'image/png') ?? ok(null)
    );

  async function salvar() {
    const arquivo = await imagem();
    if (!arquivo) return;
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = arquivo.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setAviso('Imagem salva em Downloads.');
  }

  async function compartilhar() {
    const arquivo = await imagem();
    if (!arquivo) return;
    if (navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: 'Meu horário' });
      } catch {
        // A pessoa fechou o compartilhar: nada a fazer.
      }
    } else {
      await salvar();
      setAviso('Este navegador não compartilha imagens; ela foi salva em Downloads.');
    }
  }

  const escolha = <T extends string>(atual: T, set: (v: T) => void, opcoes: [T, string][], rotulo: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ width: 70, color: 'var(--texto-suave)' }}>{rotulo}</span>
      <div className="fila-chips" role="group" aria-label={rotulo}>
        {opcoes.map(([v, nome]) => (
          <button key={v} type="button" className="chip" aria-pressed={atual === v} onClick={() => set(v)}>
            {nome}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <>
      <div className="veu" onClick={aoFechar} />
      <div className="dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-compartilhar">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="titulo-compartilhar" style={{ margin: 0, fontSize: 20 }}>
            Compartilhar o horário
          </h2>
          <button type="button" className="botao secundario" onClick={aoFechar} aria-label="Fechar" style={{ padding: '0 12px' }} autoFocus>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', margin: '12px 0', background: 'var(--superficie-2)', borderRadius: 14, padding: 12 }}>
          <canvas
            ref={tela}
            role="img"
            aria-label="Prévia da imagem do horário da semana"
            style={{ maxWidth: '100%', maxHeight: '45vh', height: 'auto', width: 'auto', borderRadius: 10, boxShadow: '0 6px 24px rgba(0,0,0,0.3)' }}
          />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {escolha(
            tema,
            setTema,
            [
              ['escuro', 'Escuro'],
              ['claro', 'Claro']
            ],
            'Tema'
          )}
          {escolha(
            formato,
            setFormato,
            [
              ['story', 'Story'],
              ['quadrado', 'Quadrado']
            ],
            'Formato'
          )}
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44 }}>
            <input type="checkbox" checked={salas} onChange={(e) => setSalas(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--azul)' }} />
            Mostrar as salas
          </label>
        </div>
        {aviso && (
          <p className="apagado pequeno" role="status">
            {aviso}
          </p>
        )}
        <p className="apagado pequeno">A imagem é feita no seu aparelho; nada passa pelo servidor.</p>
        <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
          <button type="button" className="botao secundario" style={{ flex: 1 }} onClick={salvar}>
            <Icone nome="baixar" tamanho={18} /> Salvar imagem
          </button>
          <button type="button" className="botao" style={{ flex: 1 }} onClick={compartilhar}>
            <Icone nome="compartilhar" tamanho={18} /> Compartilhar
          </button>
        </div>
      </div>
    </>
  );
}
