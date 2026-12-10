import type { LugarCampus } from 'compartilhado';

/**
 * Lugares do campus e a planta de dentro de cada um, no mesmo sistema de coordenadas do desenho
 * do mapa (viewBox 0 0 358 276). As plantas abaixo são EXEMPLOS: a posição das salas ainda não foi
 * mapeada. Quando o campus for mapeado, é só trocar `salas` de cada andar (x, y, largura, altura e
 * nome) e marcar `mapeado: true`; a tela usa estes dados como estão.
 */
/** Campi do CEFET-MG, por cidade. Só Timóteo tem mapa por enquanto. */
export const CAMPI: { id: string; cidade: string; pronto: boolean }[] = [
  { id: 'araxa', cidade: 'Araxá', pronto: false },
  { id: 'belo-horizonte', cidade: 'Belo Horizonte', pronto: false },
  { id: 'contagem', cidade: 'Contagem', pronto: false },
  { id: 'curvelo', cidade: 'Curvelo', pronto: false },
  { id: 'divinopolis', cidade: 'Divinópolis', pronto: false },
  { id: 'leopoldina', cidade: 'Leopoldina', pronto: false },
  { id: 'nepomuceno', cidade: 'Nepomuceno', pronto: false },
  { id: 'timoteo', cidade: 'Timóteo', pronto: true },
  { id: 'varginha', cidade: 'Varginha', pronto: false }
];
export const CAMPUS_PADRAO = 'timoteo';

export type Ponto = LugarCampus | 'portaria' | 'cantina' | 'restaurante';

export interface Comodo {
  x: number;
  y: number;
  w: number;
  h: number;
  nome: string;
  tipo?: 'sala' | 'lab' | 'banheiro' | 'escada' | 'apoio' | 'quadra' | 'corredor' | 'passeio' | 'jardim' | 'acesso' | 'predio' | 'rotulo';
}

export interface Andar {
  nome: string;
  comodos: Comodo[];
}

export interface Lugar {
  ponto: Ponto;
  nome: string;
  /** Uma linha sobre o lugar. */
  resumo: string;
  /** O que se sabe que tem lá (além das salas de aula do aluno). */
  tem: string[];
  /** Caixa do prédio no desenho (para o zoom). */
  caixa: { x: number; y: number; w: number; h: number };
  andares: Andar[];
  mapeado: boolean;
  /** De onde vem o desenho, quando não é exemplo nem mapeamento completo. */
  nota?: string;
}

/** Linha de salas iguais lado a lado (para montar os exemplos). */
function fileira(x: number, y: number, larguraTotal: number, h: number, nomes: [string, Comodo['tipo']?][]): Comodo[] {
  const w = larguraTotal / nomes.length;
  return nomes.map(([nome, tipo = 'sala'], i) => ({ x: x + i * w, y, w, h, nome, tipo }));
}

export const LUGARES: Record<string, Lugar> = {
  'bloco-b': {
    ponto: 'B',
    nome: 'Bloco B',
    resumo: 'O das salas de aula, em frente à portaria',
    tem: [],
    caixa: { x: 203, y: 128, w: 142, h: 23 },
    mapeado: false,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          ...fileira(203, 128, 142, 15, [['Sala'], ['Sala'], ['Sala'], ['Escada', 'escada'], ['Sala'], ['Sala'], ['WC', 'banheiro'], ['Sala']]),
          { x: 203, y: 143, w: 142, h: 8, nome: 'Corredor', tipo: 'corredor' }
        ]
      },
      {
        nome: '1º andar',
        comodos: [
          ...fileira(203, 128, 142, 15, [['Sala'], ['Lab.', 'lab'], ['Lab.', 'lab'], ['Escada', 'escada'], ['Sala'], ['Sala'], ['WC', 'banheiro'], ['Sala']]),
          { x: 203, y: 143, w: 142, h: 8, nome: 'Corredor', tipo: 'corredor' }
        ]
      }
    ]
  },
  'bloco-a': {
    ponto: 'A',
    nome: 'Bloco A',
    resumo: 'Ao longo da rua, à esquerda de quem entra',
    tem: ['Sala do Grêmio'],
    caixa: { x: 41, y: 179, w: 144, h: 47 },
    mapeado: false,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          ...fileira(41, 208, 144, 11, [['Sala'], ['Sala'], ['Grêmio', 'apoio'], ['Sala'], ['WC', 'banheiro'], ['Sala'], ['Sala']]),
          { x: 41, y: 219, w: 144, h: 7, nome: 'Corredor', tipo: 'corredor' },
          { x: 69, y: 179, w: 15, h: 15, nome: 'Sala' },
          { x: 69, y: 194, w: 15, h: 14, nome: 'Escada', tipo: 'escada' }
        ]
      },
      {
        nome: '1º andar',
        comodos: [
          ...fileira(41, 208, 144, 11, [['Sala'], ['Lab.', 'lab'], ['Sala'], ['Sala'], ['WC', 'banheiro'], ['Sala'], ['Sala']]),
          { x: 41, y: 219, w: 144, h: 7, nome: 'Corredor', tipo: 'corredor' },
          { x: 69, y: 179, w: 15, h: 15, nome: 'Sala' },
          { x: 69, y: 194, w: 15, h: 14, nome: 'Escada', tipo: 'escada' }
        ]
      }
    ]
  },
  ginasio: {
    ponto: 'quadra',
    nome: 'Ginásio poliesportivo',
    resumo: 'Quadra coberta, atrás do Bloco B',
    tem: ['Aulas de Educação Física'],
    caixa: { x: 228, y: 41, w: 47, h: 60 },
    mapeado: false,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 231, y: 44, w: 41, h: 42, nome: 'Quadra', tipo: 'quadra' },
          { x: 228, y: 89, w: 23.5, h: 12, nome: 'Vestiário', tipo: 'banheiro' },
          { x: 251.5, y: 89, w: 23.5, h: 12, nome: 'Vestiário', tipo: 'banheiro' }
        ]
      }
    ]
  },
  portaria: {
    ponto: 'portaria',
    nome: 'Portaria',
    resumo: 'Entrada do campus, pela Rua 19 de Novembro',
    tem: ['Achados e perdidos'],
    caixa: { x: 188, y: 226, w: 32, h: 16 },
    mapeado: false,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 190, y: 228, w: 13, h: 9, nome: 'Recepção', tipo: 'apoio' },
          { x: 205, y: 228, w: 13, h: 9, nome: 'Achados e perdidos', tipo: 'apoio' }
        ]
      }
    ]
  },
  cantina: {
    ponto: 'cantina',
    nome: 'Cantina',
    resumo: 'Perto do estacionamento, à esquerda da rua interna',
    tem: [],
    caixa: { x: 112, y: 145, w: 13, h: 10 },
    mapeado: false,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 112, y: 145, w: 13, h: 3.5, nome: 'Balcão', tipo: 'apoio' },
          { x: 112, y: 148.5, w: 13, h: 6.5, nome: 'Mesas', tipo: 'corredor' }
        ]
      }
    ]
  },
  // Do projeto do edital (planta de implantação, CEFET-MG, 25/06/2024, rev. 13/08/2024): prédio de
  // 15,30 × 30,30 m, passeio de 1,50 m (2,55 m a oeste), jardim até a Rua 31 de Março com o portão de
  // carga e descarga e o de saída de resíduos. Escala do desenho: ~1,58 unidade por metro.
  restaurante: {
    ponto: 'restaurante',
    nome: 'Restaurante',
    resumo: 'Em projeto: entre o Bloco B e a Rua 31 de Março',
    tem: ['Prédio de 15,3 × 30,3 m', 'Portão de carga e descarga e saída de resíduos pela Rua 31 de Março'],
    caixa: { x: 296, y: 162, w: 55, h: 57 },
    mapeado: true,
    nota: 'Desenho do projeto do edital de 2024: contorno do prédio e acessos. A divisão de dentro não foi publicada.',
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 296, y: 164.6, w: 14, h: 2.4, nome: '', tipo: 'passeio' },
          { x: 306, y: 164.6, w: 30.4, h: 52.8, nome: '', tipo: 'passeio' },
          { x: 310, y: 167, w: 24, h: 48, nome: 'Restaurante estudantil', tipo: 'predio' },
          { x: 336.4, y: 164.6, w: 14.6, h: 52.8, nome: '', tipo: 'jardim' },
          { x: 336.4, y: 173.8, w: 14.6, h: 4.6, nome: '', tipo: 'acesso' },
          { x: 336.4, y: 179.5, w: 14.6, h: 8, nome: 'Carga e descarga', tipo: 'rotulo' },
          { x: 336.4, y: 201.8, w: 14.6, h: 4.6, nome: '', tipo: 'acesso' },
          { x: 336.4, y: 207, w: 14.6, h: 8, nome: 'Saída de resíduos', tipo: 'rotulo' }
        ]
      }
    ]
  }
};

export const ORDEM_DOS_LUGARES = ['bloco-b', 'bloco-a', 'ginasio', 'portaria', 'cantina', 'restaurante'];

export const slugDoPonto = (p: Ponto) => ORDEM_DOS_LUGARES.find((s) => LUGARES[s]!.ponto === p)!;

/** Proporção do desenho (largura / altura). */
export const PROPORCAO = 358 / 276;
export const CAMPUS_TODO = { x: 0, y: 0, w: 358, h: 276 };

/** Enquadramento do zoom: o prédio com pouca folga (os blocos são compridos), na proporção do desenho. */
export function enquadrar(c: Lugar['caixa']) {
  const w = Math.max(c.w * 1.08, c.h * 1.18 * PROPORCAO, 44);
  const h = w / PROPORCAO;
  return { x: c.x + c.w / 2 - w / 2, y: c.y + c.h / 2 - h / 2, w, h };
}
