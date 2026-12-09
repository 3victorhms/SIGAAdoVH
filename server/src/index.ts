import { criarApp } from './app.js';
import { lerConfig } from './config.js';
import { completarCadeia } from './fonte/certificado.js';
import { FonteFicticia } from './fonte/ficticia.js';
import { FonteReal } from './fonte/real.js';
import { log } from './log.js';
import { FonteQuadro } from './quadro/baixar.js';
import { Sessoes } from './sessoes.js';
import { ContagemUso } from './uso.js';

const config = lerConfig();

if (!config.ficticio) {
  try {
    const r = await completarCadeia(config.urlSigaa);
    log('info', 'certificado', { intermediario_adicionado: r.corrigido });
  } catch (erro) {
    // Sem cadeia completa o login vai falhar; o servidor sobe mesmo assim para a interface
    // mostrar "SIGAA indisponível" em vez de não abrir.
    log('erro', 'certificado_falhou', { mensagem: erro instanceof Error ? erro.message : 'desconhecido' });
  }
}

const sessoes = new Sessoes(config.minutosInatividade);
sessoes.iniciarVarredura();
const fonte = config.ficticio ? new FonteFicticia() : new FonteReal(config.urlSigaa);
const quadro = config.quadro ? new FonteQuadro(config.quadro) : undefined;
// Já busca o quadro de horários ao subir, para o primeiro aluno não esperar.
void quadro?.obter();
const uso = new ContagemUso(config.uso.ligado ? config.uso.bancoUrl : null);
const app = criarApp({ config, fonte, sessoes, quadro, uso });

const servidor = app.listen(config.porta, () => {
  log('info', 'iniciado', { porta: config.porta, ficticio: config.ficticio });
});

async function desligar() {
  log('info', 'desligando', { sessoes: sessoes.total });
  servidor.close();
  await Promise.all([sessoes.encerrarTodas(), uso.encerrar()]);
  process.exit(0);
}
process.on('SIGINT', desligar);
process.on('SIGTERM', desligar);

// A biblioteca às vezes deixa erros de rede escaparem fora de um await; não derruba o servidor.
process.on('unhandledRejection', (motivo) => {
  log('erro', 'promessa_sem_tratamento', { mensagem: motivo instanceof Error ? motivo.message.slice(0, 200) : 'desconhecido' });
});
