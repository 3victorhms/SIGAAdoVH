import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { RespostaRelato } from 'compartilhado';
import { api } from '../api';
import { useSessao } from '../sessao';
import { Voltar } from '../componentes/Partes';
import { nomeDaTela } from '../uso';

const TIPOS = [
  ['horario', 'Horário errado'],
  ['nota', 'Nota ou falta diferente do SIGAA'],
  ['abre', 'Tela não abre'],
  ['lento', 'Muito lento'],
  ['outro', 'Outra coisa']
] as const;

function aparelho(): string {
  const ua = navigator.userAgent;
  const sistema = /iPhone|iPad|iPod/.test(ua)
    ? 'iPhone/iPad'
    : /Android/.test(ua)
      ? 'Android'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'outro';
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'outro';
  const instalado = matchMedia('(display-mode: standalone)').matches ? ' · app instalado' : '';
  return `${sistema} · ${navegador}${instalado}`;
}

/**
 * "Relatar problema": vira um aviso (issue) no GitHub do projeto. Vai junto só a tela, a versão
 * do app e o tipo de aparelho; nome, matrícula, notas e senha nunca vão.
 */
export function Relatar() {
  const { aluno } = useSessao();
  const local = useLocation();
  const navegar = useNavigate();
  // A tela de onde a pessoa veio (o menu passa no estado da navegação).
  const de = (local.state as { de?: string } | null)?.de ?? '/';
  const [caminho, busca = ''] = de.split('?');
  const tela = nomeDaTela(caminho!, busca ? `?${busca}` : '');
  const [tipo, setTipo] = useState<(typeof TIPOS)[number][0]>('horario');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<'escrevendo' | 'enviando' | 'enviado' | 'link' | 'erro'>('escrevendo');
  const [link, setLink] = useState('');
  const [erro, setErro] = useState('');

  async function enviar() {
    setEstado('enviando');
    try {
      const r = await api<RespostaRelato>('/relato', { metodo: 'POST', corpo: { tipo, texto, tela, versao: __VERSAO__, plataforma: aparelho() } });
      if (r.enviado) setEstado('enviado');
      else {
        setLink(r.link ?? '');
        setEstado('link');
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para enviar agora.');
      setEstado('erro');
    }
  }

  const voltar = (
    <button type="button" className="botao secundario" onClick={() => navegar(aluno ? de : '/entrar')}>
      Voltar ao app
    </button>
  );

  if (estado === 'enviado' || estado === 'link') {
    return (
      <main className="pagina" style={{ maxWidth: 560, textAlign: 'center', paddingTop: 60 }}>
        {estado === 'enviado' && (
          <span className="selo-ok" aria-hidden="true">
            ✓
          </span>
        )}
        {estado === 'enviado' ? (
          <>
            <h1 className="titulo" style={{ marginTop: 12 }}>
              Obrigado!
            </h1>
            <p style={{ color: 'var(--texto-suave)', margin: '8px 0 20px' }}>
              O relato chegou. Se for um erro do app, a correção aparece como “versão nova” quando ficar pronta.
            </p>
          </>
        ) : (
          <>
            <h1 className="titulo" style={{ marginTop: 12 }}>
              Falta um passo
            </h1>
            <p style={{ color: 'var(--texto-suave)', margin: '8px 0 20px' }}>
              O envio automático está desligado agora. O texto já está pronto: abra no GitHub e toque em <strong>Submit new issue</strong> (precisa de conta no
              GitHub).
            </p>
            <a className="botao" href={link} target="_blank" rel="noreferrer" style={{ marginBottom: 10 }}>
              Abrir no GitHub
            </a>
          </>
        )}
        <div>{voltar}</div>
      </main>
    );
  }

  return (
    <main className="pagina" style={{ maxWidth: 640 }}>
      <Voltar para={aluno ? de : '/entrar'} />
      <h1 className="titulo">Relatar problema</h1>

      <section className="cartao">
        <h2 style={{ fontSize: 16, marginBottom: 10 }}>O que aconteceu?</h2>
        <div className="fila-chips" role="group" aria-label="Tipo de problema" style={{ flexWrap: 'wrap' }}>
          {TIPOS.map(([chave, nome]) => (
            <button key={chave} type="button" className="chip" aria-pressed={tipo === chave} onClick={() => setTipo(chave)}>
              {nome}
            </button>
          ))}
        </div>
        <label htmlFor="relato" style={{ display: 'block', fontWeight: 600, margin: '14px 0 8px' }}>
          Conte com suas palavras
        </label>
        <textarea
          id="relato"
          className="campo-texto"
          rows={5}
          maxLength={2000}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: no horário, Física aparece na terça mas a aula é na quarta."
        />
      </section>

      <section className="cartao">
        <p className="rotulo-secao">Vai junto, para ajudar a achar o erro</p>
        <p style={{ color: 'var(--texto-suave)' }}>
          Tela em que você estava ({telaLegivel(tela)}) · versão do app ({__VERSAO__}) · {aparelho()}
        </p>
        <p className="rotulo-secao" style={{ marginTop: 12 }}>
          Não vai
        </p>
        <p style={{ color: 'var(--texto-suave)' }}>Senha, matrícula, nome, notas e faltas.</p>
        <p className="apagado pequeno" style={{ marginTop: 12 }}>
          O relato fica público no GitHub do projeto, sem o seu nome. Números longos (como matrícula ou telefone) e e-mails escritos no texto são apagados antes
          de enviar.
        </p>
      </section>

      {estado === 'erro' && (
        <p className="aviso erro" role="alert">
          {erro}
        </p>
      )}
      <button
        type="button"
        className="botao"
        style={{ width: '100%' }}
        disabled={texto.trim().length < 5 || estado === 'enviando'}
        onClick={enviar}
        aria-describedby={texto.trim().length < 5 ? 'dica-enviar' : undefined}
      >
        {estado === 'enviando' ? 'Enviando…' : 'Enviar'}
      </button>
      {texto.trim().length < 5 && (
        <p id="dica-enviar" className="apagado pequeno" style={{ marginTop: 8, textAlign: 'center' }}>
          Conte em poucas palavras o que aconteceu para poder enviar.
        </p>
      )}
    </main>
  );
}

const TELAS: [RegExp, string][] = [
  [/^\/$/, 'Início'],
  [/^\/hoje/, 'Hoje'],
  [/^\/horario/, 'Horário'],
  [/^\/boletim/, 'Boletim'],
  [/^\/turmas\//, 'página de uma turma'],
  [/^\/calendario/, 'Calendário acadêmico'],
  [/^\/estrutura/, 'Estrutura curricular'],
  [/^\/busca/, 'Buscar'],
  [/^\/mapa/, 'Mapa do campus'],
  [/^\/sobre/, 'Sobre'],
  [/^\/entrar/, 'Entrar']
];

/** Nome da tela para a pessoa ler ("/turmas/:id/aulas" → "página de uma turma, aba aulas"). O código técnico vai no relato. */
function telaLegivel(tela: string): string {
  const nome = TELAS.find(([re]) => re.test(tela))?.[1] ?? tela;
  const aba = tela.match(/^\/turmas\/[^/]+\/(\w+)/)?.[1];
  return aba ? `${nome}, aba ${aba}` : nome;
}
