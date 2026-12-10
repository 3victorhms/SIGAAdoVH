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

export type Ponto = LugarCampus | 'portaria' | 'cantina' | 'restaurante' | 'gramado' | 'bloco-c' | 'estacionamento' | 'area-descoberta';

export interface Comodo {
  x: number;
  y: number;
  w: number;
  h: number;
  nome: string;
  tipo?:
    | 'sala'
    | 'lab'
    | 'banheiro'
    | 'escada'
    | 'apoio'
    | 'quadra'
    | 'corredor'
    | 'passeio'
    | 'jardim'
    | 'acesso'
    | 'predio'
    | 'rotulo'
    | 'cozinha'
    | 'balcao'
    | 'mesa'
    | 'mesaDePedra';
  /** Tocar aqui leva ao zoom deste outro lugar (ex.: a obra do Bloco C vista do ginásio). */
  leva?: Ponto;
  /** Nome escrito de lado (cômodo comprido e estreito, como uma arquibancada). */
  vertical?: boolean;
  /** Onde escrever o nome, se não for no meio (ex.: salão com mesas no meio). */
  rotulo?: [number, number];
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
  /** O zoom enquadra só a caixa, na proporção dela (prédio em pé), em vez da proporção do mapa. */
  enquadramentoProprio?: boolean;
  /** Quantos andares o prédio tem, mesmo sem a planta deles. */
  numeroDeAndares?: number;
  /** Prédio ainda em construção: o zoom escreve "Em obras" neste ponto. */
  emObras?: [number, number];
  /** Planta ainda não mapeada: o zoom mostra "Planta em breve" neste ponto, no lugar de salas inventadas. */
  emBreve?: [number, number];
}

export const LUGARES: Record<string, Lugar> = {
  'bloco-b': {
    ponto: 'B',
    nome: 'Bloco B',
    resumo: 'O das salas de aula, em frente à portaria',
    tem: [],
    caixa: { x: 203, y: 128, w: 142, h: 23 },
    mapeado: false,
    numeroDeAndares: 2,
    emBreve: [274, 139.5],
    andares: []
  },

  'bloco-a': {
    ponto: 'A',
    nome: 'Bloco A',
    resumo: 'Ao longo da rua, à esquerda de quem entra',
    tem: ['Sala do Grêmio'],
    caixa: { x: 41, y: 179, w: 144, h: 47 },
    mapeado: false,
    numeroDeAndares: 2,
    emBreve: [113, 217],
    andares: []
  },

  // Ginásio (esboço do Victor): arquibancadas só do lado oeste, em dois trechos; embaixo delas, de norte a
  // sul, a sala de materiais, o banheiro masculino, o feminino e a sala da limpeza. O vão entre os dois
  // trechos tem os bebedouros e dá passagem para a área de expansão, onde está sendo construído o Bloco C.
  // As larguras das salas e arquibancadas estão um pouco maiores que no esboço, para os nomes caberem.
  ginasio: {
    ponto: 'quadra',
    nome: 'Ginásio poliesportivo',
    resumo: 'Quadra coberta, atrás do Bloco B',
    tem: [
      'Aulas de Educação Física',
      'Arquibancadas de um lado só, com salas embaixo: materiais, banheiro masculino, banheiro feminino e limpeza',
      'Bebedouros no vão entre as arquibancadas, que dá passagem para o Bloco C (em construção)'
    ],
    // Folga em cima para o botão "Campus todo" não cobrir a sala de materiais, e à esquerda para aparecer o
    // caminho do vão dos bebedouros até o Bloco C.
    caixa: { x: 211, y: 31, w: 64, h: 70 },
    enquadramentoProprio: true,
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 243, y: 43, w: 30, h: 56, nome: 'Quadra', tipo: 'quadra' },
          { x: 228, y: 41, w: 8, h: 10, nome: 'Sala de materiais', tipo: 'sala' },
          { x: 228, y: 51, w: 8, h: 12.5, nome: 'Banheiro masculino', tipo: 'banheiro' },
          { x: 228, y: 63.5, w: 13, h: 7, nome: 'Bebedouros', tipo: 'corredor' },
          { x: 228, y: 70.5, w: 8, h: 16, nome: 'Banheiro feminino', tipo: 'banheiro' },
          { x: 228, y: 86.5, w: 8, h: 14.5, nome: 'Sala da limpeza', tipo: 'sala' },
          { x: 236, y: 41, w: 5, h: 22.5, nome: 'Arquibancada', tipo: 'escada', vertical: true },
          { x: 236, y: 70.5, w: 5, h: 30.5, nome: 'Arquibancada', tipo: 'escada', vertical: true },
          // Caminho do vão dos bebedouros até a obra do Bloco C (a área da obra continua para a esquerda).
          { x: 162, y: 44, w: 58, h: 50, nome: '', tipo: 'acesso', leva: 'bloco-c' },
          { x: 219.5, y: 63.5, w: 9, h: 7, nome: '', tipo: 'corredor' },
          { x: 211.5, y: 52, w: 8, h: 30, nome: 'Bloco C em obras', tipo: 'rotulo', leva: 'bloco-c' }
        ]
      }
    ]
  },
  // Bloco C: está sendo construído na "área para expansão" da planta de implantação, a oeste do ginásio. O
  // tamanho do prédio não foi publicado; o desenho marca só a área da obra.
  'bloco-c': {
    ponto: 'bloco-c',
    nome: 'Bloco C',
    resumo: 'Em construção, ao lado do ginásio',
    tem: ['Prédio novo, ainda em obras', 'Passagem pelo vão das arquibancadas do ginásio, onde ficam os bebedouros'],
    // Inclui a beira do ginásio, para aparecer a passagem até o vão dos bebedouros.
    caixa: { x: 160, y: 42, w: 82, h: 54 },
    enquadramentoProprio: true,
    mapeado: true,
    emObras: [191, 69],
    nota: 'O Bloco C ainda está em obras. A área marcada é a da obra, não o tamanho do prédio.',
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 228, y: 41, w: 20, h: 60, nome: 'Ginásio', tipo: 'predio', rotulo: [235.5, 54], leva: 'quadra' },
          { x: 220, y: 63.5, w: 16, h: 7, nome: 'Bebedouros', tipo: 'corredor', leva: 'quadra' }
        ]
      }
    ]
  },
  // Portaria (foto do Victor): um prédio só; a porta dos pedestres fica dentro dele, junto à guarita, e
  // os carros e vans entram ao lado (a leste). O achados e perdidos fica no vão entre a pista de
  // veículos e o gramado.
  portaria: {
    ponto: 'portaria',
    nome: 'Portaria',
    resumo: 'Entrada pela Rua 19 de Novembro: pedestres entram por uma porta dentro da portaria; carros e vans entram pela pista ao lado',
    tem: ['Achados e perdidos, no vão entre a entrada de veículos e o gramado'],
    caixa: { x: 186, y: 224, w: 42, h: 20 },
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 188, y: 228, w: 20, h: 10, nome: '', tipo: 'predio' },
          { x: 188.6, y: 228.6, w: 8.4, h: 8.8, nome: 'Entrada de pedestres', tipo: 'corredor' },
          { x: 197.6, y: 228.6, w: 9.8, h: 8.8, nome: 'Guarita', tipo: 'apoio' },
          { x: 209, y: 226, w: 9.5, h: 14, nome: 'Carros e vans', tipo: 'corredor' },
          { x: 218.7, y: 226, w: 5, h: 14, nome: 'Achados e perdidos', tipo: 'cozinha' }
        ]
      }
    ]
  },
  // Gramado entre a via de entrada, o Bloco B e o restaurante (planta de implantação). O bicicletário é
  // uma fileira dupla na borda oeste: uma do lado de fora, encostada no gramado, e outra já no gramado,
  // encostada no cinza (informação do Victor).
  gramado: {
    ponto: 'gramado',
    nome: 'Gramado',
    resumo: 'Logo depois da portaria, entre a via de entrada, o Bloco B e o restaurante',
    tem: ['Bicicletário: fileira dupla na borda oeste, uma de cada lado da beira do gramado'],
    caixa: { x: 219, y: 160, w: 89, h: 79 },
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 221.7, y: 172, w: 2.2, h: 44, nome: '', tipo: 'predio' },
          { x: 224.1, y: 172, w: 2.2, h: 44, nome: '', tipo: 'predio' },
          { x: 227.5, y: 186, w: 30, h: 16, nome: 'Bicicletário', tipo: 'rotulo' }
        ]
      }
    ]
  },
  // Cantina: três mesinhas de pedra redondas, com bancos em volta, espaçadas formando quase um triângulo.
  cantina: {
    ponto: 'cantina',
    nome: 'Cantina',
    resumo: 'Perto do estacionamento, à esquerda da rua interna',
    tem: ['Três mesinhas de pedra'],
    // Folga em volta (mais em cima, por causa do botão "Campus todo").
    caixa: { x: 110, y: 140.5, w: 17, h: 15 },
    enquadramentoProprio: true,
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 112, y: 145, w: 13, h: 10, nome: '', tipo: 'passeio' },
          { x: 113.6, y: 146.2, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' },
          { x: 120.8, y: 147.1, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' },
          { x: 116.9, y: 151.4, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' }
        ]
      }
    ]
  },
  // Estacionamento (planta de implantação): duas pistas de mão única em volta de um canteiro; entra pela
  // pista de cima, no sentido do Bloco A, e sai pela de baixo. Vagas de moto na borda do canteiro e vagas
  // preferenciais no fim da fileira de cima e no meio da de baixo.
  estacionamento: {
    ponto: 'estacionamento',
    nome: 'Estacionamento',
    resumo: 'Ao lado da rua interna, entre a portaria e a cantina',
    tem: [
      'Entrada pela pista de cima e saída pela de baixo, em volta de um canteiro',
      'Fileira de vagas de moto na borda do canteiro',
      'Vagas preferenciais (♿, idosos e pessoas com deficiência) no fim da fileira de cima e no meio da fileira de baixo'
    ],
    caixa: { x: 86, y: 157, w: 109, h: 47 },
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 127.6, y: 158.9, w: 31.5, h: 7.2, nome: 'Vagas', tipo: 'sala' },
          { x: 159.1, y: 158.9, w: 10.6, h: 7.2, nome: '♿', tipo: 'lab' },
          { x: 86, y: 167, w: 109, h: 8.9, nome: '← Pista de entrada', tipo: 'corredor' },
          { x: 86, y: 175.9, w: 18, h: 10.9, nome: '', tipo: 'corredor' },
          { x: 191, y: 175.9, w: 4, h: 10.9, nome: '', tipo: 'corredor' },
          { x: 86, y: 186.8, w: 109, h: 9, nome: 'Pista de saída →', tipo: 'corredor' },
          { x: 104, y: 178.5, w: 87, h: 8.3, nome: '', tipo: 'jardim' },
          { x: 104.9, y: 175.9, w: 32.8, h: 2.6, nome: '', tipo: 'acesso' },
          { x: 86.5, y: 176.3, w: 17, h: 10, nome: 'Motos', tipo: 'rotulo' },
          { x: 118, y: 178.5, w: 16.6, h: 8.3, nome: 'Vagas', tipo: 'sala' },
          { x: 147.7, y: 178.5, w: 14.9, h: 8.3, nome: 'Vagas', tipo: 'sala' },
          { x: 171, y: 178.5, w: 20, h: 8.3, nome: 'Vagas', tipo: 'sala' },
          { x: 87.8, y: 195.8, w: 58.5, h: 7.2, nome: 'Vagas', tipo: 'sala' },
          { x: 146.3, y: 195.8, w: 11.1, h: 7.2, nome: '♿', tipo: 'lab' },
          { x: 157.4, y: 195.8, w: 29, h: 7.2, nome: 'Vagas', tipo: 'sala' }
        ]
      }
    ]
  },
  // Área descoberta (marcada assim na planta de implantação): pátio aberto com quatro mesas, entre a obra do
  // Bloco C e o estacionamento.
  'area-descoberta': {
    ponto: 'area-descoberta',
    nome: 'Área descoberta',
    resumo: 'Pátio aberto com mesas, perto da cantina',
    tem: ['Quatro mesas ao ar livre'],
    caixa: { x: 159, y: 116, w: 22, h: 24 },
    enquadramentoProprio: true,
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 163, y: 122, w: 14, h: 15, nome: '', tipo: 'passeio' },
          { x: 165.4, y: 123.6, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' },
          { x: 171.8, y: 123.9, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' },
          { x: 165.2, y: 131.6, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' },
          { x: 171.8, y: 131.6, w: 2.4, h: 2.4, nome: '', tipo: 'mesaDePedra' }
        ]
      }
    ]
  },
  // Do edital do restaurante (CEFET-MG, 2024): planta de implantação (prédio de 15,30 × 30,30 m entre o
  // Bloco B e a Rua 31 de Março) e planta baixa (salão de 113 lugares, cozinha, câmaras, banheiros). A planta
  // baixa vem deitada; aqui está girada como o prédio fica no terreno: salão para o lado do campus (oeste),
  // hall de entrada ao sul, saída de usuários ao norte e área de serviço para a Rua 31 de Março (leste).
  // Escala do desenho: ~1,58 unidade por metro.
  restaurante: {
    ponto: 'restaurante',
    nome: 'Restaurante',
    resumo: 'Em projeto: entre o Bloco B e a Rua 31 de Março',
    tem: [
      'Salão de refeições com 113 lugares e buffet',
      'Hall de entrada ao sul; saída de usuários ao norte, para o lado do Bloco B',
      'Banheiros (com PcD) junto ao hall',
      'Cozinha, câmaras frias, estoque e lavagem do lado da Rua 31 de Março',
      'Portão de carga e descarga e saída de resíduos pela Rua 31 de Março'
    ],
    caixa: { x: 306, y: 164, w: 46, h: 54 },
    enquadramentoProprio: true,
    mapeado: true,
    andares: [
      {
        nome: 'Térreo',
        comodos: [
          { x: 306, y: 164.6, w: 30.4, h: 52.8, nome: '', tipo: 'passeio' },
          { x: 310, y: 167, w: 24, h: 48, nome: '', tipo: 'predio' },
          { x: 310.0, y: 167.0, w: 14.3, h: 38.38, nome: 'Salão de refeições', tipo: 'sala', rotulo: [319.4, 180] },
          { x: 310.0, y: 205.38, w: 9.6, h: 9.62, nome: 'Hall de entrada', tipo: 'apoio' },
          { x: 320.77, y: 212.28, w: 3.53, h: 2.72, nome: 'WC PcD fem.', tipo: 'banheiro' },
          { x: 324.43, y: 212.28, w: 3.17, h: 2.72, nome: 'WC PcD masc.', tipo: 'banheiro' },
          { x: 320.77, y: 210.25, w: 6.83, h: 1.9, nome: '', tipo: 'corredor' },
          { x: 320.77, y: 205.56, w: 3.53, h: 4.62, nome: 'WC fem.', tipo: 'banheiro' },
          { x: 324.43, y: 205.56, w: 3.17, h: 4.62, nome: 'WC masc.', tipo: 'banheiro' },
          { x: 327.85, y: 209.87, w: 3.05, h: 5.13, nome: 'Banho fem.', tipo: 'banheiro' },
          { x: 331.03, y: 209.87, w: 2.97, h: 5.13, nome: 'Banho masc.', tipo: 'banheiro' },
          { x: 329.76, y: 207.71, w: 4.24, h: 2.16, nome: '', tipo: 'corredor' },
          { x: 329.76, y: 205.56, w: 4.24, h: 2.16, nome: 'DML', tipo: 'cozinha' },
          { x: 324.55, y: 202.0, w: 3.05, h: 3.25, nome: 'Câmara hortifruti', tipo: 'cozinha' },
          { x: 324.55, y: 199.34, w: 3.56, h: 2.41, nome: 'Antecâmara', tipo: 'cozinha' },
          { x: 324.55, y: 195.91, w: 3.05, h: 3.3, nome: 'Câmara fria', tipo: 'cozinha' },
          { x: 324.55, y: 186.19, w: 3.81, h: 9.47, nome: 'Estoque', tipo: 'cozinha' },
          { x: 327.98, y: 182.33, w: 1.78, h: 23.05, nome: 'Corredor', tipo: 'corredor' },
          { x: 329.76, y: 201.37, w: 4.24, h: 3.88, nome: 'Recepção', tipo: 'cozinha' },
          { x: 329.89, y: 195.66, w: 4.11, h: 3.68, nome: 'Açougue', tipo: 'cozinha' },
          { x: 329.89, y: 190.07, w: 4.11, h: 4.19, nome: 'Nutricionista', tipo: 'cozinha' },
          { x: 329.89, y: 184.87, w: 4.11, h: 4.95, nome: 'Saladas', tipo: 'cozinha' },
          { x: 324.55, y: 176.59, w: 9.45, h: 9.59, nome: 'Cozinha', tipo: 'cozinha' },
          { x: 324.55, y: 167.1, w: 3.81, h: 9.39, nome: 'Lavagem de louças', tipo: 'cozinha' },
          { x: 328.49, y: 174.46, w: 5.51, h: 2.03, nome: '', tipo: 'corredor' },
          { x: 328.62, y: 170.53, w: 5.38, h: 3.81, nome: 'Lavagem de panelas', tipo: 'cozinha' },
          { x: 328.62, y: 167.1, w: 5.38, h: 3.3, nome: 'Resíduos', tipo: 'cozinha' },
          { x: 320.49, y: 191.98, w: 1.65, h: 8.25, nome: 'Buffet', tipo: 'balcao' },
          { x: 310.71, y: 201.83, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 198.15, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 194.46, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 190.78, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 187.41, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 183.75, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 180.07, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 176.49, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 172.81, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 310.71, y: 169.06, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 201.7, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 197.94, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 194.21, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 190.53, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 186.98, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 180.83, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 177.08, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 173.32, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },
          { x: 315.54, y: 169.54, w: 2.54, h: 1.12, nome: '', tipo: 'mesa' },

          { x: 336.4, y: 173.8, w: 14.6, h: 4.6, nome: '', tipo: 'acesso' },
          { x: 336.4, y: 179.5, w: 14.6, h: 8, nome: 'Carga e descarga', tipo: 'rotulo' },
          { x: 336.4, y: 201.8, w: 14.6, h: 4.6, nome: '', tipo: 'acesso' },
          { x: 336.4, y: 207, w: 14.6, h: 8, nome: 'Saída de resíduos', tipo: 'rotulo' }
        ]
      }
    ]
  }
};

export const ORDEM_DOS_LUGARES = [
  'bloco-b',
  'bloco-a',
  'bloco-c',
  'ginasio',
  'portaria',
  'gramado',
  'estacionamento',
  'cantina',
  'area-descoberta',
  'restaurante'
];

export const slugDoPonto = (p: Ponto) => ORDEM_DOS_LUGARES.find((s) => LUGARES[s]!.ponto === p)!;

/** Proporção do desenho (largura / altura). */
export const PROPORCAO = 358 / 276;
export const CAMPUS_TODO = { x: 0, y: 0, w: 358, h: 276 };

/** Enquadramento do zoom: o prédio com pouca folga (os blocos são compridos), na proporção do desenho. */
export function enquadrar(c: Lugar['caixa'], proprio = false) {
  if (proprio) return { x: c.x - 1, y: c.y - 1, w: c.w + 2, h: c.h + 2 };
  const w = Math.max(c.w * 1.08, c.h * 1.18 * PROPORCAO, 44);
  const h = w / PROPORCAO;
  return { x: c.x + c.w / 2 - w / 2, y: c.y + c.h / 2 - h / 2, w, h };
}
