import { useEffect } from 'react';
import { useLocation } from 'react-router';

/**
 * Contagem anônima de uso: manda ao servidor só o nome da tela (sem números de turma), se é
 * celular ou computador e se a tela deu erro. A pessoa pode desligar em "Sobre este app".
 */

const CHAVE = 'sigaadovh:uso';

export function usoLigado(): boolean {
  try {
    const salvo = localStorage.getItem(CHAVE);
    if (salvo) return salvo === 'sim';
  } catch {
    // Sem armazenamento: vale o padrão.
  }
  // Quem pediu ao navegador para não ser rastreado começa com a contagem desligada.
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return !(n.globalPrivacyControl || n.doNotTrack === '1');
}

export function definirUso(ligado: boolean) {
  try {
    localStorage.setItem(CHAVE, ligado ? 'sim' : 'nao');
  } catch {
    // Sem armazenamento: a escolha vale até fechar.
  }
}

/** "/turmas/304?aba=aulas" → "/turmas/:id/aulas". */
export function nomeDaTela(caminho: string, busca = ''): string {
  const base = caminho.replace(/\/\d+(?=\/|$)/g, '/:id').replace(/[^\w/:-]/g, '') || '/';
  const aba = new URLSearchParams(busca).get('aba');
  return (aba && /^\w{1,20}$/.test(aba) ? `${base}/${aba}` : base).slice(0, 60);
}

const dispositivo = () => (matchMedia('(max-width: 760px)').matches ? 'celular' : 'computador');

function enviar(tela: string, erro: boolean) {
  if (!usoLigado()) return;
  void fetch('/api/uso', {
    method: 'POST',
    credentials: 'omit',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'sigaadovh' },
    body: JSON.stringify({ tela, dispositivo: dispositivo(), erro })
  }).catch(() => undefined);
}

let telaAtual = '';
const errosAvisados = new Set<string>();

/** Conta uma visita a cada troca de tela. */
export function ContagemDeUso() {
  const local = useLocation();
  const tela = nomeDaTela(local.pathname, local.search);
  useEffect(() => {
    // Uma visita por troca de tela (o React em desenvolvimento roda o efeito duas vezes).
    if (tela === telaAtual) return;
    telaAtual = tela;
    enviar(tela, false);
  }, [tela]);
  return null;
}

/** Chamado quando uma tela não carrega (uma vez por tela, para não inflar). */
export function avisarErroDeTela() {
  if (errosAvisados.has(telaAtual)) return;
  errosAvisados.add(telaAtual);
  enviar(telaAtual, true);
}
