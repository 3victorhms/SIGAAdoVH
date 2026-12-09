export interface Config {
  porta: number;
  /** Endereço do SIGAA (sem barra no fim). */
  urlSigaa: string;
  /** Usa dados de exemplo em vez do SIGAA (para desenvolver a interface sem login real). */
  ficticio: boolean;
  producao: boolean;
  /** Minutos sem uso até a sessão ser encerrada. */
  minutosInatividade: number;
  /** Quantos proxies existem na frente do servidor (para o limite de tentativas usar o IP certo). */
  proxiesConfiaveis: number;
  /** Como ler a carga horária das disciplinas (ver RespostaNotas.cargaHorariaEm). */
  cargaHorariaEm: 'aulas' | 'horas' | null;
  /** Pasta com a interface já compilada (web/dist), servida em produção. */
  pastaWeb: string | null;
  /** Quadro de horários do campus (PDF); null = desligado. */
  quadro: { pagina: string | null; pdfs: string[]; validadeMs: number } | null;
  /**
   * "Relatar problema": vira uma issue no GitHub do projeto. Sem token, a interface recebe
   * um link para a pessoa abrir a issue (precisa de conta no GitHub).
   */
  relatos: { repo: string; token: string | null };
  /** Contagem anônima de uso; o banco (Postgres) guarda os números quando o servidor dorme. */
  uso: { ligado: boolean; bancoUrl: string | null; chave: string | null };
}

const PASTA_PDFS = 'https://www.timoteo.cefetmg.br/wp-content/uploads/sites/10/2026/08/';
/** Quadros de 2026/2 (técnico diurno e noturno, Eng. de Computação, Eng. Metalúrgica, Arquitetura). */
const PDFS_PADRAO = ['diurno-1.pdf', 'noturno.pdf', 'Engenharia-de-Computacao-2.pdf', 'Engenharia-Metalurgica-1.pdf', 'Arquitetura-e-Urbanismo-26.pdf'].map(
  (n) => PASTA_PDFS + n
);

export function lerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // No CEFET-MG a "CH" é contada em aulas de 50 min (ex.: DBF, 80 h = 2 aulas por semana no ano).
  const carga = env.CARGA_HORARIA_EM || 'aulas';
  return {
    porta: Number(env.PORT ?? 3001),
    urlSigaa: (env.SIGAA_URL ?? 'https://sig.cefetmg.br').replace(/\/+$/, ''),
    ficticio: env.SIGAA_FICTICIO === '1',
    producao: env.NODE_ENV === 'production',
    minutosInatividade: Number(env.SESSAO_MINUTOS ?? 30),
    proxiesConfiaveis: Number(env.PROXIES_CONFIAVEIS ?? 0),
    cargaHorariaEm: carga === 'aulas' || carga === 'horas' ? carga : null, // vazio = desligado
    // Em produção, por padrão serve a interface compilada (o "npm start" roda dentro de server/).
    pastaWeb: env.PASTA_WEB ?? (env.NODE_ENV === 'production' ? '../web/dist' : null),
    // Ligado por padrão com o SIGAA real; HORARIOS_QUADRO=0 desliga.
    quadro:
      env.HORARIOS_QUADRO === '0' || (env.SIGAA_FICTICIO === '1' && env.HORARIOS_QUADRO !== '1')
        ? null
        : {
            pagina: env.HORARIOS_PAGINA === '' ? null : (env.HORARIOS_PAGINA ?? 'https://www.timoteo.cefetmg.br/horarios/'),
            // Reserva, se a página não abrir (separados por vírgula).
            pdfs: (env.HORARIOS_PDF || PDFS_PADRAO.join(','))
              .split(',')
              .map((u) => u.trim())
              .filter(Boolean),
            validadeMs: Number(env.HORARIOS_HORAS ?? 12) * 3_600_000
          },
    relatos: { repo: env.RELATOS_REPO || '3victorhms/SIGAAdoVH', token: env.RELATOS_GITHUB_TOKEN || null },
    uso: { ligado: env.USO_CONTAGEM !== '0', bancoUrl: env.DATABASE_URL || null, chave: env.USO_CHAVE || null }
  };
}
