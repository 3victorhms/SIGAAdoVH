# SIGAA do VH

Uma interface nova para o SIGAA do CEFET-MG (campus Timóteo), feita para ser mais fácil de usar no
computador e no celular. Os dados continuam vindo do SIGAA: o servidor entra no SIGAA com o seu usuário,
lê as páginas (técnica chamada web scraping ou raspagem) e entrega só o que a interface precisa.

> Se trata de um projeto de estudante, sem ligação oficial com a instituição CEFET-MG.

## O que já faz

- **Entrar** com o usuário e a senha do SIGAA.
- **Início**: turmas do ano com horário, atividades (pendentes primeiro) e um aviso de "Agora / Próxima aula".
- **Hoje**: aula de agora (com intervalo), próxima aula, aulas do dia com as concluídas recolhidas,
  **novidades desde o último acesso** (notas novas e atividades novas), faltas somadas do ano e prazos da semana.
- **Horário**: grade da semana (laptop, com botão de imprimir) ou dias empilhados (celular).
- **Boletim** do ano atual: Aprovado / Ainda não passou, quanto falta dos pontos que ainda restam
  (contando o que já foi lançado no 4º bimestre), disciplinas mais difíceis primeiro e simulação das notas
  que ainda não saíram (bimestres 20/30/20/30, média 60). Anos anteriores com o resultado final do SIGAA,
  inclusive para quem já se formou.
- **Turma** com abas: Visão geral, Aulas e materiais (com busca), Desempenho (notas de cada avaliação,
  R1/R2 e mapa de frequência), Atividades (pendentes, enviadas, encerradas), Turma e Sobre a disciplina
  (plano de curso). Abas sem conteúdo não aparecem.
- **Estrutura curricular** por ano, com as disciplinas que você está cursando marcadas.
- **Impressão** do horário (folha deitada) e do boletim no mesmo estilo do app, em fundo claro.
- **Horário pelo quadro do campus**: o servidor baixa sozinho os PDFs de horários (técnico diurno e
  noturno e os cursos de graduação, na página de horários do campus Timóteo), acha a página da turma do
  aluno e usa o horário certo do grupo (G1/G2, T1/T2/T3), com sala, professor e a hora de cada aula
  lida do próprio PDF. Se o PDF não puder ser lido, vale o horário do SIGAA.
- **Calendário acadêmico** do SIGAA: em que bimestre estamos, quantos dias faltam e as próximas datas.
- **Estrutura curricular** do curso, por ano, marcando o que está sendo cursado.
- **Declaração de vínculo**: o documento oficial emitido pelo SIGAA, aberto numa aba para imprimir ou salvar em PDF.
- **Ajustar horário**: o aluno corrige à mão o horário de uma turma (fica salvo só no aparelho) e o app avisa
  se o horário oficial mudar depois.
- **Tela inicial com resumos**: aulas de hoje, boletim, calendário e atividades, cada um levando à tela completa.
- **Busca** em turmas, prazos, calendário acadêmico e nas aulas e arquivos das turmas abertas (tudo no próprio aparelho).
- **Onde fica**: mapa do campus (prédios da planta de implantação) com o bloco da sala em destaque e o caminho
  desde a portaria. O andar e a posição das salas dentro dos blocos ainda não estão no mapa.
- **Pôr na agenda**: um arquivo `.ics` com as aulas (repetindo dentro dos bimestres, sem feriados e recessos),
  as datas do calendário acadêmico e os prazos, para o Calendário do iPhone, o Google Agenda e o Outlook.
- **Baixar materiais**: cada arquivo das aulas baixa com um toque, e vários de uma vez saem num `.zip`.
- **Gráfico de notas** na turma: por bimestre (com a linha dos 60%) ou somando os pontos, com o que falta tracejado.
- **Primeira visita**: três telas curtas de apresentação, uma vez por aparelho.
- **Relatar problema**: vira uma issue no GitHub do projeto, sem nome, matrícula ou notas.
- **Contagem anônima de uso**: quantas vezes cada tela abre e quantas falham; dá para desligar em Sobre.
- **App instalável** (PWA): dá para adicionar à tela inicial do celular ou instalar no computador.
- **Sobre**: aviso de que o app não é oficial, créditos e como os dados são tratados.
- Laptop e celular com layouts próprios (barra de abas no celular).

## Testar com a sua conta do SIGAA

Antes de usar as telas, rode o diagnóstico. Ele entra no SIGAA, passa por todas as suas turmas
e mostra **só a estrutura** do que conseguiu ler (quantidades, nomes das colunas, se cada campo veio).
Notas, faltas, nomes e matrículas não aparecem, então dá para copiar o resultado e mandar.

```bash
npm install
npm run diagnostico     # pede usuário e senha; leva alguns minutos
```

Depois, para usar as telas com a conta real:

```bash
npm run dev             # abra http://localhost:5173
```

Não precisa hospedar para testar: o servidor e a interface rodam no seu computador pelo localhost e só ele
conversa com o SIGAA. Para abrir no celular, conectado no mesmo Wi-Fi:

```bash
npm run dev:celular     # o terminal mostra um endereço "Network", ex.: http://192.168.0.10:5173
```

Os comandos funcionam no Windows (PowerShell ou Prompt), Linux e macOS. Precisa do Node 22.

## Como rodar

```bash
npm install
npm run dev:ficticio   # dados de exemplo, sem entrar no SIGAA
# ou
npm run dev            # SIGAA de verdade
```

Abra http://localhost:5173. No modo fictício, qualquer usuário entra; a senha `errada` simula senha incorreta.

Para produção (o servidor entrega a interface e a API na mesma porta):

```bash
npm run build
npm start              # porta 3001 (mude com PORT)
```

As opções ficam em [.env.example](.env.example). `HORARIOS_QUADRO=0` desliga o quadro do campus;
`HORARIOS_PDF` aceita uma lista separada por vírgulas, inclusive arquivos locais
(`file:///caminho/horarios.pdf`, útil sem internet).

```bash
npm test               # testes da biblioteca, das regras, do servidor e da interface
```

## Como está organizado

| Pasta | O que tem |
| --- | --- |
| `packages/sigaa-api-cefet` | Fork da [sigaa-api](https://github.com/GeovaneSchmitz/sigaa-api) (MIT) adaptado ao SIGAA do CEFET-MG, com testes em `testes-cefet/` |
| `packages/compartilhado` | Tipos da API e regras usadas nos dois lados: leitura do horário, "agora/próxima", "quanto falta", nomes |
| `server` | API em Express: login, sessões, cache e as rotas `/api/...` |
| `web` | Interface em React (Vite) |

### API

| Rota | O que devolve |
| --- | --- |
| `POST /api/sessao` | Entra (`{ usuario, senha }`) |
| `GET /api/sessao` | Quem está logado |
| `DELETE /api/sessao` | Sai |
| `GET /api/inicio` | Aluno, turmas (com horário lido) e atividades |
| `GET /api/turmas/:id` | Turma: notícias, aulas e tarefas, cada parte separada |
| `GET /api/turmas/:id/frequencia` | Frequência de cada aula e estatísticas |
| `GET /api/turmas/:id/participantes` | Docentes e discentes |
| `GET /api/turmas/:id/plano` | Plano de curso |
| `GET /api/estrutura` | Estrutura curricular (por enquanto só no modo fictício) |
| `GET /api/notas` | Notas e faltas de todas as turmas do ano |
| `POST /api/atualizar` | Esquece o cache e busca de novo no SIGAA |
| `POST /api/agenda` | Monta o `.ics` (`{ aulas, datas, atividades, lembrete, ajustes }`) e devolve um link de 5 minutos |
| `POST /api/turmas/:id/arquivos` | Prepara o download de arquivos das aulas (`{ ids }`): um vai como está, vários num `.zip` |
| `GET /api/baixar/:token` | Entrega o arquivo preparado (o link vale 5 minutos e não precisa do cookie) |
| `POST /api/relato` | Relato de problema (vira issue no GitHub; sem token, devolve o link para abrir à mão) |
| `POST /api/uso` | Contagem anônima (`{ tela, dispositivo, erro }`) |
| `GET /api/uso?chave=` | Os números dos últimos 30 dias (só com `USO_CHAVE`) |
| `GET /api/saude` | Se o servidor está no ar |

Pedidos que mudam algo (`POST`, `DELETE`) precisam do cabeçalho `X-Requested-With: sigaadovh` por questões de segurança.

## Decisões de segurança e privacidade

- **A senha não é guardada.** Ela vai para o SIGAA no login e some; o servidor guarda só a sessão aberta
  no SIGAA, na memória. Reiniciar o servidor desloga todo mundo.
- A sessão expira depois de 30 minutos sem uso (`SESSAO_MINUTOS`) ou quando o SIGAA a encerra, cujo tempo de sessão é 60 minutos; caso ocorra, é preciso realizar o login novamente.
- O cookie é `HttpOnly`, `SameSite=Strict` e `Secure` em produção.
- Limite de tentativas de login por IP e por usuário (para não bloquear a conta de ninguém no SIGAA).
- Uma operação por vez em cada conta (o SIGAA guarda o estado da navegação) e cache curto para não
  sobrecarregar o SIGAA.
- Os logs não têm usuário, nome, matrícula, notas nem o identificador da sessão.
- As **novidades** são calculadas no navegador: o que você já viu fica no `localStorage` do aparelho, não no servidor.
- Os **links de download** (agenda e materiais) valem 5 minutos; os de arquivos do SIGAA valem uma vez só.
  Arquivos vêm com `Content-Disposition: attachment` e CSP `sandbox`, para nada do SIGAA rodar no domínio do app.
- **Relatos** viram issues públicas: o servidor apaga do texto números longos (matrícula, CPF, telefone) e e-mails.
- A **contagem de uso** guarda só tela, dia, celular/computador e erro. Sem matrícula, IP, cookie ou hora.
  Quem tem "Não rastrear" (GPC/DNT) no navegador começa com ela desligada.
- O SIGAA do CEFET-MG não envia o certificado intermediário; o servidor baixa e **confere** esse certificado
  (como o navegador faz) em vez de desligar a verificação de HTTPS.

## O que ainda falta ou precisa ser conferido [EM BREVE]

- **Formato da coluna "Horário"**: o código espera o padrão do SIGAA (`2T23` = segunda, T2 e T3).
  Se o CEFET usar outro formato, a turma aparece com o texto original e sem horário.
- **Horário de cada código** (M1 = 7:00–7:50…) está em `packages/compartilhado/src/horario.ts`; os da noite ainda não.
- **Limite de faltas**: depende de saber se a "CH Total" está em aulas ou em horas (`CARGA_HORARIA_EM`).
  Sem isso, a tela mostra só o total de faltas do ano.
- **Sala** de cada aula não vem do SIGAA (no protótipo ela veio do quadro de horários).
- **Outros grupos** no horário (G1/G2, T1/T2/T3): o SIGAA de cada aluno só mostra as turmas dele.
- **Boletim de anos anteriores**, PDF do boletim, declaração de vínculo, calendário e chamados ainda abrem o SIGAA original.
- Notícias sem data (cada data exige abrir a notícia no SIGAA).
- Avisar quando sair nota nova (precisaria guardar a senha ou manter a sessão aberta; está em planejamento sobre alternativas).

## Créditos

Leitura do SIGAA feita com a [sigaa-api](https://github.com/GeovaneSchmitz/sigaa-api), de Geovane Schmitz (licença MIT),
com adaptações para o CEFET-MG Timóteo em `packages/sigaa-api-cefet`. Feito por Victor Hugo Mendes Soares com auxílio do Claude Code na implementação.
