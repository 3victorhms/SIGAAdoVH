import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Area, Secao } from 'compartilhado';
import { Icone } from './Icone';
import { useAgora } from '../dados';
import { avisarErroDeTela } from '../uso';
import { ErroDaApi } from '../api';

export function Migalhas({ itens }: { itens: [string, string | null][] }) {
  return (
    <nav aria-label="Caminho" className="migalhas so-largo">
      {itens.map(([texto, href], i) => (
        <span key={texto} style={{ display: 'contents' }}>
          {i > 0 && <Icone nome="direita" tamanho={14} />}
          {href ? <Link to={href}>{texto}</Link> : <span aria-current="page">{texto}</span>}
        </span>
      ))}
    </nav>
  );
}

/**
 * "‹ Voltar" igual em todas as telas. Sem `para`, volta uma tela no histórico (ou ao Início, se a tela
 * foi aberta direto por um link). `soCelular` esconde no computador, onde as migalhas já mostram o caminho.
 */
export function Voltar({ para, rotulo = 'Voltar', soCelular = false }: { para?: string; rotulo?: string; soCelular?: boolean }) {
  const navegar = useNavigate();
  const classe = `voltar nao-imprimir${soCelular ? ' so-celular-flex' : ''}`;
  if (para) {
    return (
      <Link to={para} className={classe}>
        <Icone nome="esquerda" tamanho={18} /> {rotulo}
      </Link>
    );
  }
  const temHistorico = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  return (
    <button type="button" className={`link-botao ${classe}`} onClick={() => (temHistorico ? navegar(-1) : navegar('/'))}>
      <Icone nome="esquerda" tamanho={18} /> {rotulo}
    </button>
  );
}

export function Esqueleto({ linhas = 3, altura = 18 }: { linhas?: number; altura?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esqueleto" style={{ height: altura, width: `${90 - i * 12}%` }} />
      ))}
    </div>
  );
}

/** Erros que não mudam tentando de novo (a tela não existe no SIGAA, pedido inválido…): sem o botão. */
const PERMANENTES = new Set(['nao_encontrado', 'invalido', 'credenciais', 'nao_autenticado']);

export function ErroCarregar({ erro, tentarDeNovo }: { erro: Error; tentarDeNovo?: () => void }) {
  useEffect(() => avisarErroDeTela(), []);
  const permanente = erro instanceof ErroDaApi && PERMANENTES.has(erro.codigo);
  return (
    <div className="aviso erro" role="alert">
      {erro.message}{' '}
      {tentarDeNovo && !permanente && (
        <button type="button" className="link-botao" onClick={tentarDeNovo}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

/** Mostra uma seção que pode ter falhado sozinha, sem derrubar a tela. */
export function MostrarSecao<T>({ secao, children }: { secao: Secao<T> | undefined; children: (dados: T) => ReactNode }) {
  if (!secao) return <Esqueleto />;
  if (!secao.ok) return <p className="aviso">{secao.erro}</p>;
  return <>{children(secao.dados)}</>;
}

export function EtiquetaArea({ area }: { area: Area }) {
  return <span className={`etiqueta ${area}`}>{area === 'tecnica' ? 'Técnica' : 'Formação geral'}</span>;
}

export const corDaArea = (area: Area) => (area === 'tecnica' ? 'var(--azul)' : 'var(--laranja)');

export function dataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function dataHora(iso: string): string {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dataCurta(iso)} às ${hora}`;
}

/** "segunda-feira, 7 de dezembro" → "Segunda-feira, 7 de dezembro". */
export function dataPorExtenso(d: Date): string {
  const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Grupo das disciplinas técnicas, que costumam ser divididas (o SIGAA chama de "Turma 02").
 * Nas outras o número não muda nada para o aluno, então não aparece. Mesmo texto em todas as telas.
 */
export function grupoDaTurma(turma: { area: string; numeroTurma: string | null }): string | null {
  if (turma.area !== 'tecnica' || !turma.numeroTurma) return null;
  const n = Number(turma.numeroTurma.replace(/\D/g, ''));
  return Number.isFinite(n) && n > 0 ? `Grupo ${n}` : null;
}

/** "Atualizado agora mesmo" / "há 7 min" / "às 14:05": de quando são os dados mostrados. */
export function Atualizado({ em, carregando }: { em: Date | null; carregando?: boolean }) {
  const agora = useAgora();
  if (carregando) return <span className="apagado pequeno">Atualizando…</span>;
  if (!em) return null;
  const min = Math.floor((agora.getTime() - em.getTime()) / 60_000);
  const texto = min < 1 ? 'agora mesmo' : min < 60 ? `há ${min} min` : `às ${em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  return (
    <span className="apagado pequeno" title={em.toLocaleString('pt-BR')}>
      Atualizado {texto}
    </span>
  );
}
