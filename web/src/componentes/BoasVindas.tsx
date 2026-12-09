import { useEffect, useState } from 'react';
import { Icone } from './Icone';

const CHAVE = 'sigaadovh:boas-vindas';

export function jaViuBoasVindas(): boolean {
  try {
    return localStorage.getItem(CHAVE) === '1';
  } catch {
    return true;
  }
}

function marcarComoVisto() {
  try {
    localStorage.setItem(CHAVE, '1');
  } catch {
    // Sem armazenamento: aparece de novo na próxima vez, sem problema.
  }
}

/** Para "Ver a apresentação de novo" (em Sobre). */
export function reverBoasVindas() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    // Sem armazenamento: nada a fazer.
  }
}

interface EventoInstalar extends Event {
  prompt(): Promise<void>;
}
let pedidoInstalar: EventoInstalar | null = null;
// O Chrome avisa uma vez que dá para instalar; guardamos para o botão "Instalar agora".
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pedidoInstalar = e as EventoInstalar;
});

const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const ehIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/**
 * Apresentação na primeira visita: o que é o app e três telas curtas sobre o que ele faz, uma vez só por aparelho. Fica marcada
 * mesmo depois de sair da conta (não diz nada sobre a pessoa).
 */
export function BoasVindas({ aoFechar }: { aoFechar: () => void }) {
  const passos = instalado() ? 3 : 4;
  const [passo, setPasso] = useState(0);
  const fechar = () => {
    marcarComoVisto();
    aoFechar();
  };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  return (
    <div className="boas-vindas" role="dialog" aria-modal="true" aria-labelledby="titulo-boas-vindas">
      <div className="boas-vindas-topo">
        <span className="apagado pequeno">
          {passo + 1} de {passos}
        </span>
        <button type="button" className="link-botao" onClick={fechar} style={{ minHeight: 44 }}>
          Pular
        </button>
      </div>

      <div className="boas-vindas-corpo">
        {passo === 0 && (
          <>
            <div className="bv-ilustracao bv-antes-depois" aria-hidden="true">
              <div className="bv-sigaa">
                <span className="bv-sigaa-topo">SIGAA · Portal do Discente</span>
                <span className="bv-linha" />
                <span className="bv-linha curta" />
                <span className="bv-linha" />
                <span className="bv-linha curta" />
              </div>
              <Icone nome="direita" tamanho={22} espessura={2.4} />
              <div className="bv-app">
                <span className="bv-app-cartao">Notas</span>
                <span className="bv-app-cartao">Horário</span>
                <span className="bv-app-cartao">Faltas</span>
              </div>
            </div>
            <h1 id="titulo-boas-vindas">O seu SIGAA, mais simples</h1>
            <p>
              O SIGAA do VH mostra as mesmas informações do SIGAA do CEFET-MG (notas, faltas, horário, turmas e materiais), organizadas para achar rápido, até
              no celular.
            </p>
            <p>Ele não é o sistema oficial: em caso de dúvida, vale o que está no SIGAA, que fica a um toque no menu.</p>
          </>
        )}
        {passo === 1 && (
          <>
            <div className="bv-ilustracao" aria-hidden="true">
              <p className="rotulo">Agora</p>
              <strong style={{ fontSize: 18 }}>Desenvolvimento Baseado em Frameworks</strong>
              <span style={{ color: 'var(--texto-suave)', fontSize: 14 }}>13:50–15:30 · Sala 47</span>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <span className="bv-mini azul">
                  Boletim
                  <br />
                  <b>11 de 13</b> aprovadas
                </span>
                <span className="bv-mini laranja">
                  Atividades
                  <br />
                  <b>2</b> esta semana
                </span>
              </div>
            </div>
            <h1 id="titulo-boas-vindas">Seu dia numa tela só</h1>
            <p>A tela inicial mostra a aula de agora, como está o boletim e o que vence nesta semana. Toque num cartão para abrir os detalhes.</p>
          </>
        )}
        {passo === 2 && (
          <>
            <div className="bv-ilustracao" aria-hidden="true">
              <div className="bv-grade">
                <span />
                <span>Seg</span>
                <span>Ter</span>
                <span>T2</span>
                <span className="bv-aula azul">Emp.</span>
                <span className="bv-aula geral">Química</span>
                <span>T4</span>
                <span className="bv-aula azul">
                  DBF <b>G2</b>
                </span>
                <span />
              </div>
            </div>
            <h1 id="titulo-boas-vindas">O horário do seu grupo</h1>
            <p>
              O horário vem do quadro que o campus publica, já com a sala e o seu grupo. Toque na sala para ver onde fica. Se algo estiver diferente, abra a
              turma e toque em <strong>Ajustar horário</strong>.
            </p>
          </>
        )}
        {passo === 3 && (
          <>
            <div className="bv-ilustracao" aria-hidden="true">
              <Icone nome="baixar" tamanho={40} />
            </div>
            <h1 id="titulo-boas-vindas">Deixe na tela do celular</h1>
            {pedidoInstalar ? (
              <p>Instalado, o app abre como os outros, sem a barra do navegador, e mostra o último horário mesmo sem internet.</p>
            ) : ehIos() ? (
              <p>
                No Safari, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>. O app abre como os outros, sem a
                barra do navegador.
              </p>
            ) : (
              <p>
                No Chrome, toque nos três pontos e depois em <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>). O app abre como os
                outros, sem a barra do navegador.
              </p>
            )}
          </>
        )}
      </div>

      <div className="boas-vindas-pontos" aria-hidden="true">
        {Array.from({ length: passos }, (_, i) => (
          <span key={i} className={i === passo ? 'atual' : ''} />
        ))}
      </div>
      <div className="boas-vindas-acoes">
        {passo > 0 && (
          <button type="button" className="botao secundario" onClick={() => setPasso(passo - 1)}>
            Voltar
          </button>
        )}
        {passo === 3 && pedidoInstalar ? (
          <button
            type="button"
            className="botao"
            style={{ flex: 1 }}
            onClick={async () => {
              await pedidoInstalar?.prompt().catch(() => undefined);
              pedidoInstalar = null;
              fechar();
            }}
          >
            Instalar agora
          </button>
        ) : (
          <button type="button" className="botao" style={{ flex: 1 }} onClick={() => (passo + 1 >= passos ? fechar() : setPasso(passo + 1))} autoFocus>
            {passo + 1 >= passos ? 'Começar' : 'Próximo'}
          </button>
        )}
      </div>
    </div>
  );
}
