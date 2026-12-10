import { useEffect, useState } from 'react';
import type { RespostaAgenda } from 'compartilhado';
import { api } from '../api';
import { lerAjustes } from '../ajustes';
import { lerTarefas } from '../tarefas';
import { Icone } from './Icone';

type Plataforma = 'ios' | 'android' | 'computador';

function plataforma(): Plataforma {
  const ua = navigator.userAgent;
  // iPad com iPadOS se apresenta como Mac, mas tem toque.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'computador';
}

const OPCOES = [
  [
    'aulas',
    'Aulas da semana',
    'Com sala e professor. Repetem toda semana dentro dos bimestres e pulam os recessos e feriados que estão no calendário do SIGAA.'
  ],
  ['datas', 'Datas do calendário acadêmico', 'Início e fim dos bimestres, prazos e as demais datas que o SIGAA traz.'],
  ['atividades', 'Tarefas e provas', 'Os prazos que os professores puseram no SIGAA e que ainda vão acontecer.'],
  ['minhas', 'Minhas tarefas', 'As tarefas com data que você anotou em A fazer.']
] as const;

const LEMBRETES_PRAZO = [
  ['vespera', 'Na véspera, às 19h'],
  ['manha', 'No dia, às 7h'],
  ['duas', '2 horas antes'],
  ['', 'Sem lembrete']
] as const;

/**
 * Gera um arquivo de agenda (.ics) que abre no Calendário do iPhone, no Google Agenda e no Outlook.
 * Os ajustes de horário feitos à mão vão junto (eles ficam só neste aparelho).
 */
export function PorNaAgenda({ aoFechar }: { aoFechar: () => void }) {
  const minhas = lerTarefas().minhas.filter((t) => !t.feita && t.data);
  const [marcado, setMarcado] = useState<Record<(typeof OPCOES)[number][0], boolean>>({
    aulas: true,
    datas: true,
    atividades: true,
    minhas: minhas.length > 0
  });
  const [lembrete, setLembrete] = useState('10');
  const [lembretePrazo, setLembretePrazo] = useState('vespera');
  const [estado, setEstado] = useState<'escolhendo' | 'gerando' | 'pronto' | 'erro'>('escolhendo');
  const [resultado, setResultado] = useState<RespostaAgenda | null>(null);
  const [erro, setErro] = useState('');
  const onde = plataforma();

  useEffect(() => {
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aoFechar]);

  async function gerar() {
    setEstado('gerando');
    try {
      const ajustes = Object.fromEntries(Object.entries(lerAjustes()).map(([k, a]) => [k, { faixas: a.faixas }]));
      const r = await api<RespostaAgenda>('/agenda', {
        metodo: 'POST',
        corpo: {
          aulas: marcado.aulas,
          datas: marcado.datas,
          atividades: marcado.atividades,
          minhasTarefas: marcado.minhas ? minhas.map((t) => ({ titulo: t.materia ? `${t.titulo} (${t.materia})` : t.titulo, data: t.data })) : [],
          lembrete: lembrete === '0' ? null : Number(lembrete),
          lembretePrazo: lembretePrazo || null,
          ajustes,
          abrir: onde === 'ios' ? 'ios' : 'baixar'
        }
      });
      setResultado(r);
      setEstado('pronto');
      window.location.assign(r.url);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não deu para gerar agora.');
      setEstado('erro');
    }
  }

  const nada = !marcado.aulas && !marcado.datas && !marcado.atividades && !(marcado.minhas && minhas.length > 0);
  const opcoes = OPCOES.filter(([chave]) => chave !== 'minhas' || minhas.length > 0);

  return (
    <>
      <div className="veu" onClick={aoFechar} />
      <div className="dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-agenda">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="titulo-agenda" style={{ margin: 0, fontSize: 20 }}>
            {estado === 'pronto' ? 'Arquivo pronto' : 'Pôr na agenda do celular'}
          </h2>
          <button type="button" className="botao secundario" onClick={aoFechar} aria-label="Fechar" style={{ padding: '0 12px' }} autoFocus>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </div>

        {estado === 'pronto' && resultado ? (
          <div style={{ marginTop: 12 }}>
            <p style={{ color: 'var(--texto-suave)' }}>
              {resultado.eventos} {resultado.eventos === 1 ? 'evento' : 'eventos'} no arquivo <strong>horario-sigaadovh.ics</strong>.
            </p>
            <ol className="passos-agenda">
              {onde === 'ios' && (
                <>
                  <li>
                    O iPhone mostra os eventos: toque em <strong>Adicionar Tudo</strong> e escolha o calendário.
                  </li>
                  <li>
                    Se nada aparecer (no app instalado), abra o <a href={resultado.url}>arquivo</a> no Safari.
                  </li>
                </>
              )}
              {onde === 'android' && (
                <>
                  <li>
                    Abra o arquivo baixado (na notificação ou em <strong>Downloads</strong>).
                  </li>
                  <li>
                    Escolha o <strong>Google Agenda</strong> e confirme a importação.
                  </li>
                </>
              )}
              {onde === 'computador' && (
                <>
                  <li>
                    <strong>Google Agenda:</strong> em calendar.google.com, Configurações → Importar e exportar → escolha o arquivo.
                  </li>
                  <li>
                    <strong>Outlook ou Calendário do Mac:</strong> abra o arquivo baixado.
                  </li>
                </>
              )}
            </ol>
            <p className="apagado pequeno">
              É uma cópia do horário de hoje: se ele mudar, gere de novo. No Google Agenda, importar de novo atualiza os eventos em vez de repetir.
            </p>
            {resultado.semCalendario && (
              <p className="aviso" style={{ marginTop: 8 }}>
                O calendário acadêmico não abriu agora, então as aulas vão até o fim do período sem pular feriados.
              </p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 14 }}>
              <a className="botao secundario" href={resultado.url}>
                Baixar de novo
              </a>
              <button type="button" className="botao" onClick={aoFechar}>
                Pronto
              </button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ color: 'var(--texto-suave)', margin: '8px 0 14px' }}>
              Gera um arquivo que o Calendário do iPhone, o Google Agenda e o Outlook abrem. Escolha o que entra:
            </p>
            <div className="lista-escolha">
              {opcoes.map(([chave, titulo, detalhe]) => (
                <label key={chave} className="item clicavel">
                  <input type="checkbox" checked={marcado[chave]} onChange={() => setMarcado({ ...marcado, [chave]: !marcado[chave] })} />
                  <span className="item-corpo">
                    <span className="item-titulo" style={{ display: 'block' }}>
                      {titulo}
                    </span>
                    <span className="item-sub">{detalhe}</span>
                  </span>
                </label>
              ))}
            </div>
            {marcado.aulas && (
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '12px 2px' }}>
                Lembrete antes de cada aula
                <select className="seletor" value={lembrete} onChange={(e) => setLembrete(e.target.value)}>
                  <option value="0">Nenhum</option>
                  <option value="5">5 min</option>
                  <option value="10">10 min</option>
                  <option value="15">15 min</option>
                  <option value="30">30 min</option>
                </select>
              </label>
            )}
            {(marcado.atividades || (marcado.minhas && minhas.length > 0)) && (
              <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, margin: '12px 2px' }}>
                Lembrete dos prazos
                <select className="seletor" value={lembretePrazo} onChange={(e) => setLembretePrazo(e.target.value)}>
                  {LEMBRETES_PRAZO.map(([v, nome]) => (
                    <option key={v} value={v}>
                      {nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(marcado.atividades || marcado.minhas) && (
              <p className="apagado pequeno" style={{ margin: '0 2px 8px' }}>
                Quem avisa é a agenda do celular, mesmo com o app fechado. Um prazo novo ou mudado só entra baixando o arquivo de novo.
              </p>
            )}
            {estado === 'erro' && (
              <p className="aviso erro" role="alert">
                {erro}
              </p>
            )}
            <button type="button" className="botao" style={{ width: '100%', marginTop: 8 }} disabled={nada || estado === 'gerando'} onClick={gerar}>
              <Icone nome="agenda" tamanho={18} />
              {estado === 'gerando' ? 'Gerando…' : 'Baixar arquivo da agenda'}
            </button>
          </>
        )}
      </div>
    </>
  );
}
