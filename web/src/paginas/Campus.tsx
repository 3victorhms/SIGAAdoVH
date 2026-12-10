import { Icone, type NomeIcone } from '../componentes/Icone';
import { SIGAA_ORIGINAL } from '../componentes/Layout';
import { Migalhas, Voltar } from '../componentes/Partes';

interface Atalho {
  titulo: string;
  sub: string;
  href: string;
  icone: NomeIcone;
  cor: string;
}

/** Endereços públicos do CEFET-MG e do campus Timóteo. Abrem fora do app; nada passa pelo servidor. */
const GRUPOS: [string, Atalho[]][] = [
  [
    'Estudos',
    [
      {
        titulo: 'Biblioteca',
        sub: 'Pesquisar, renovar e reservar livros',
        href: 'https://www.biblioteca.cefetmg.br/',
        icone: 'arquivo',
        cor: 'var(--verde)'
      },
      {
        titulo: 'Página de horários',
        sub: 'Quadro de horários do campus em PDF',
        href: 'https://www.timoteo.cefetmg.br/horarios/',
        icone: 'horario',
        cor: 'var(--azul)'
      },
      {
        titulo: 'AVA (Moodle)',
        sub: 'Ambiente virtual usado por alguns professores',
        href: 'https://ava.cefetmg.br/',
        icone: 'tarefa',
        cor: 'var(--azul-claro)'
      },
      {
        titulo: 'SIGAA original',
        sub: 'Para o que este app ainda não faz',
        href: SIGAA_ORIGINAL,
        icone: 'externo',
        cor: 'var(--texto-apagado)'
      }
    ]
  ],
  [
    'Conta e contato',
    [
      {
        titulo: 'E-mail institucional',
        sub: 'Entra com a Identidade Única (seu login do CEFET)',
        href: 'http://email.cefetmg.br/',
        icone: 'forum',
        cor: 'var(--laranja)'
      },
      {
        titulo: 'Identidade Única',
        sub: 'Senha do e-mail institucional e de outros sistemas do CEFET',
        href: 'https://iu.cefetmg.br/',
        icone: 'olho',
        cor: 'var(--azul)'
      },
      {
        titulo: 'Site do campus Timóteo',
        sub: 'Notícias, editais e contatos dos setores',
        href: 'https://www.timoteo.cefetmg.br/',
        icone: 'aviso',
        cor: 'var(--verde)'
      },
      {
        titulo: 'Ligar para a portaria',
        sub: '(31) 3845-4600',
        href: 'tel:+553138454600',
        icone: 'sino',
        cor: 'var(--laranja)'
      }
    ]
  ]
];

/** Atalhos para os outros sistemas do CEFET que o aluno usa, num lugar só. */
export function Campus() {
  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Atalhos do campus', null]
        ]}
      />
      <Voltar />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Atalhos do campus</h1>
          <p className="subtitulo">Os outros sistemas do CEFET, num lugar só. Abrem numa aba nova.</p>
        </div>
      </div>

      {GRUPOS.map(([grupo, atalhos]) => (
        <section key={grupo} aria-label={grupo} style={{ marginBottom: 16 }}>
          <p className="rotulo-secao">{grupo}</p>
          <ul className="lista cartao" style={{ padding: 4 }}>
            {atalhos.map((a) => (
              <li key={a.href}>
                <a className="item clicavel" href={a.href} target={a.href.startsWith('tel:') ? undefined : '_blank'} rel="noreferrer">
                  <span className="item-icone" style={{ background: 'var(--superficie-2)', color: a.cor }}>
                    <Icone nome={a.icone} tamanho={18} />
                  </span>
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {a.titulo}
                    </span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {a.sub}
                    </span>
                  </span>
                  {!a.href.startsWith('tel:') && <Icone nome="externo" tamanho={16} />}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <p className="item-sub" style={{ marginTop: 8 }}>
        A senha de cada sistema é digitada no próprio site, nunca aqui. Se um endereço mudar, use “Relatar problema” no menu.
      </p>
    </main>
  );
}
