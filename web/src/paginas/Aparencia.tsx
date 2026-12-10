import { useState } from 'react';
import { aplicarAparencia, lerAparencia, NOMES_DO_TAMANHO, salvarAparencia, type Aparencia as Ajustes, type Tamanho, type Tema } from '../aparencia';
import { Migalhas, Voltar } from '../componentes/Partes';

const TEMAS: [Tema, string][] = [
  ['auto', 'Automático'],
  ['claro', 'Claro'],
  ['escuro', 'Escuro']
];

/** Tamanho do app, mais contraste e tema. Vale na hora e fica guardado neste aparelho. */
export function Aparencia() {
  const [ajustes, setAjustes] = useState<Ajustes>(lerAparencia);

  function mudar(parcial: Partial<Ajustes>) {
    const novo = { ...ajustes, ...parcial };
    setAjustes(novo);
    salvarAparencia(novo);
  }

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Aparência', null]
        ]}
      />
      <Voltar />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Aparência</h1>
          <p className="subtitulo">Vale para o app todo e fica guardado só neste aparelho.</p>
        </div>
      </div>

      <p className="rotulo-secao">Prévia</p>
      <section className="cartao" aria-label="Prévia" style={{ marginBottom: 16 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--verde)' }}>Agora</p>
        <p style={{ margin: '4px 0 0', fontSize: 22, fontWeight: 700 }}>Química</p>
        <p style={{ margin: '4px 0 0', color: 'var(--texto-apagado)' }}>13:50–14:40 · Sala 11 · Grupo 2</p>
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--borda)' }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--texto-apagado)' }}>Próxima aula</p>
          <p style={{ margin: '4px 0 0', fontWeight: 600 }}>Física, às 14:55</p>
        </div>
      </section>

      <section className="cartao" style={{ marginBottom: 12 }}>
        <label htmlFor="tamanho" style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
          Tamanho <span style={{ fontWeight: 500, color: 'var(--azul-claro)' }}>{NOMES_DO_TAMANHO[ajustes.tamanho]}</span>
        </label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
          <span aria-hidden="true" style={{ fontSize: 13, color: 'var(--texto-apagado)' }}>
            A
          </span>
          <input
            id="tamanho"
            type="range"
            min={0}
            max={3}
            step={1}
            value={ajustes.tamanho}
            aria-valuetext={NOMES_DO_TAMANHO[ajustes.tamanho]}
            onChange={(e) => mudar({ tamanho: Number(e.target.value) as Tamanho })}
            style={{ flex: 1, height: 44, accentColor: 'var(--azul)' }}
          />
          <span aria-hidden="true" style={{ fontSize: 22, color: 'var(--texto-apagado)' }}>
            A
          </span>
        </div>
      </section>

      <section className="cartao compacto">
        <label className="item" style={{ cursor: 'pointer' }}>
          <span className="item-corpo">
            <span className="item-titulo" style={{ display: 'block' }}>
              Mais contraste
            </span>
            <span className="item-sub" style={{ display: 'block' }}>
              Textos apagados e bordas ficam mais fortes
            </span>
          </span>
          <input
            type="checkbox"
            checked={ajustes.contraste}
            onChange={(e) => mudar({ contraste: e.target.checked })}
            style={{ width: 22, height: 22, accentColor: 'var(--azul)' }}
          />
        </label>
        <div style={{ padding: '4px 12px 12px' }}>
          <p id="rotulo-tema" style={{ fontWeight: 600, margin: '4px 0 8px' }}>
            Tema
          </p>
          <div className="fila-chips" role="group" aria-labelledby="rotulo-tema" style={{ flexWrap: 'wrap' }}>
            {TEMAS.map(([id, nome]) => (
              <button key={id} type="button" className="chip" aria-pressed={ajustes.tema === id} onClick={() => mudar({ tema: id })}>
                {nome}
              </button>
            ))}
          </div>
          <p className="apagado pequeno" style={{ marginTop: 8 }}>
            Automático segue o modo claro ou escuro do aparelho.
          </p>
        </div>
      </section>
    </main>
  );
}

// Aplica o que estiver guardado assim que o app carrega (antes da primeira tela).
aplicarAparencia(lerAparencia());
