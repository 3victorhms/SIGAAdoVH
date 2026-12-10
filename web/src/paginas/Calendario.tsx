import { useSearchParams } from 'react-router';
import { dataLocal, momentoDoCalendario, proximasDatas, type CalendarioAcademico, type EtapaCalendario } from 'compartilhado';
import { useAgora, useDados } from '../dados';
import { ErroCarregar, Esqueleto, Migalhas } from '../componentes/Partes';

const curta = (iso: string) => dataLocal(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const longa = (iso: string) => dataLocal(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
const emDias = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`);

export function Calendario() {
  const [busca, setBusca] = useSearchParams();
  const anoPedido = busca.get('ano');
  const { dados, erro, recarregar } = useDados<CalendarioAcademico>(anoPedido ? `/calendario?ano=${encodeURIComponent(anoPedido)}` : '/calendario');
  const agora = useAgora();
  const ehAnoAtual = dados ? dados.ano === String(agora.getFullYear()) : false;
  const momento = dados && ehAnoAtual ? momentoDoCalendario(dados, agora) : null;
  const proximas = dados && ehAnoAtual ? proximasDatas(dados, agora) : [];
  const comuns = dados ? datasComuns(dados.etapas) : [];

  return (
    <main className="pagina">
      <Migalhas
        itens={[
          ['Início', '/'],
          ['Calendário acadêmico', null]
        ]}
      />
      <div className="pagina-cabecalho">
        <div>
          <h1 className="titulo">Calendário acadêmico {dados?.ano ?? anoPedido ?? ''}</h1>
          {dados?.nivel && <p className="subtitulo">{formatar(dados.nivel)}</p>}
        </div>
        {dados && dados.anos.length > 1 && (
          <label className="nao-imprimir" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="apagado pequeno">Ano</span>
            <select
              className="seletor"
              value={dados.ano}
              onChange={(e) => setBusca(e.target.value === String(agora.getFullYear()) ? {} : { ano: e.target.value })}
            >
              {dados.anos.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {erro && !dados ? (
        <ErroCarregar erro={erro} tentarDeNovo={recarregar} />
      ) : !dados ? (
        <Esqueleto forma="blocos" linhas={4} />
      ) : (
        <>
          {momento && (
            <section className="faixa-agora" style={{ marginBottom: 16, cursor: 'default' }}>
              <span style={{ flex: 1 }}>
                {momento.tipo === 'etapa' ? (
                  <>
                    <strong>{maiuscula(momento.etapa.nome)}</strong> termina {emDias(momento.diasParaFim)}
                    <span className="apagado"> · {longa(momento.etapa.fim!)}</span>
                    <span className="barra-falta" aria-hidden="true" style={{ marginTop: 8 }}>
                      <span style={{ width: `${Math.round(momento.progresso * 100)}%`, background: 'var(--azul)' }} />
                    </span>
                  </>
                ) : momento.tipo === 'fechamento' ? (
                  <>
                    <strong>Bimestres encerrados</strong> · o ano letivo termina {emDias(momento.diasParaFim)}
                    <span className="apagado"> · {longa(momento.fim)}</span>
                  </>
                ) : momento.tipo === 'encerrado' ? (
                  <>
                    <strong>Ano letivo encerrado</strong>
                    {momento.fim && <span className="apagado"> · terminou em {longa(momento.fim)}</span>}
                  </>
                ) : (
                  <>
                    <strong>{momento.tipo === 'pausa' ? 'Recesso' : 'O ano ainda não começou'}</strong> · {momento.proxima.nome} começa{' '}
                    {emDias(momento.diasParaInicio)}
                    <span className="apagado"> · {longa(momento.proxima.inicio!)}</span>
                  </>
                )}
              </span>
            </section>
          )}

          <div className="colunas">
            <section className="principal" aria-label="Bimestres">
              <div className="grade-etapas">
                {dados.etapas.map((e) => (
                  <CartaoEtapa
                    key={e.nome}
                    etapa={e}
                    atual={momento?.tipo === 'etapa' && momento.etapa.nome === e.nome}
                    comuns={new Set(comuns.map((c) => `${c.data}|${c.nome}`))}
                  />
                ))}
              </div>
              {comuns.map((c) => (
                <p key={c.nome} className="apagado pequeno" style={{ marginTop: 10 }}>
                  {nomeEvento(c.nome)} (vale para todos os bimestres): {curta(c.data)}
                </p>
              ))}
            </section>
            <aside className="lateral">
              {proximas.length > 0 && (
                <>
                  <div className="secao-titulo">
                    <h2>Próximas datas</h2>
                  </div>
                  <ul className="cartao compacto lista" style={{ marginBottom: 16 }}>
                    {proximas.map((d) => (
                      <li key={d.data + d.nome} className="item">
                        <span className="data-bloco">
                          <strong>{dataLocal(d.data).getDate()}</strong>
                          <span>{dataLocal(d.data).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
                        </span>
                        <span className="item-corpo">
                          <span className="item-titulo" style={{ display: 'block' }}>
                            {nomeEvento(d.nome)}
                          </span>
                          <span className="item-sub">
                            {d.etapa ? `${maiuscula(d.etapa)} · ` : ''}
                            {emDias(Math.round((dataLocal(d.data).getTime() - dataLocal(isoDe(agora)).getTime()) / 86_400_000))}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="secao-titulo">
                <h2>Períodos</h2>
              </div>
              <ul className="cartao compacto lista">
                {dados.periodos.map((p) => (
                  <li key={p.nome} className="item">
                    <span className="item-corpo">
                      <span className="item-titulo" style={{ display: 'block' }}>
                        {p.nome}
                      </span>
                      <span className="item-sub">{p.inicio === p.fim ? longa(p.inicio) : `${longa(p.inicio)} a ${longa(p.fim)}`}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
          <p className="apagado pequeno">Datas do calendário oficial do SIGAA. Feriados e eventos da escola que não estão lá também não aparecem aqui.</p>
        </>
      )}
    </main>
  );
}

/** Datas que se repetem iguais em todos os bimestres (ex.: um único fim de lançamento de notas): mostradas uma vez só. */
function datasComuns(etapas: EtapaCalendario[]): { nome: string; data: string }[] {
  if (etapas.length < 2) return [];
  const chave = (e: { nome: string; data: string }) => `${e.data}|${e.nome}`;
  const [primeira, ...resto] = etapas;
  return primeira!.eventos.filter((e) => resto.every((r) => r.eventos.some((x) => chave(x) === chave(e))));
}

function CartaoEtapa({ etapa, atual, comuns }: { etapa: EtapaCalendario; atual: boolean; comuns: Set<string> }) {
  const outros = etapa.eventos.filter((e) => e.data !== etapa.inicio && e.data !== etapa.fim && !comuns.has(`${e.data}|${e.nome}`));
  return (
    <section className={`cartao ${atual ? 'etapa-atual' : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: 17 }}>{maiuscula(etapa.nome)}</h3>
        {atual && <span className="etiqueta azul">Agora</span>}
      </div>
      {etapa.inicio && etapa.fim && (
        <p className="numeros" style={{ margin: '6px 0 0', fontSize: 15 }}>
          {curta(etapa.inicio)} – {curta(etapa.fim)}
        </p>
      )}
      {outros.map((e) => (
        <p key={e.nome} className="apagado pequeno" style={{ margin: '6px 0 0' }}>
          {nomeEvento(e.nome)}: {curta(e.data)}
        </p>
      ))}
    </section>
  );
}

const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "Fim do Período de Lançamento de Notas" → "Fim do lançamento de notas"; "Início do 1o. Bimestre" → "Início do 1º bimestre". */
function nomeEvento(nome: string): string {
  return nome
    .replace(/Per[ií]odo de Lan[çc]amento de Notas/i, 'lançamento de notas')
    .replace(/(\d)o\.?\s*Bimestre/i, '$1º bimestre')
    .replace(/^Fim: /, 'Fim do ')
    .replace(/Per[ií]odo Letivo/, 'ano letivo');
}
function formatar(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}
