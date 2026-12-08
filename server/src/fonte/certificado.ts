// O servidor do SIGAA do CEFET-MG não envia o certificado intermediário.
// Navegadores baixam esse certificado sozinhos (pelo endereço que vem dentro do
// certificado do site), mas o Node não, e dá o erro "unable to verify the first certificate".
//
// Este módulo faz o mesmo que o navegador: baixa o intermediário, confere que ele foi
// assinado por uma autoridade confiável do Node e que foi ele quem assinou o certificado
// do site, e só então o adiciona às requisições HTTPS. A verificação continua ligada.

import tls from 'node:tls';
import https from 'node:https';
import { X509Certificate } from 'node:crypto';

function conectar(host: string, porta: number, opcoes: tls.ConnectionOptions): Promise<tls.DetailedPeerCertificate> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port: porta, servername: host, ...opcoes }, () => {
      const cert = socket.getPeerCertificate(true);
      socket.end();
      resolve(cert);
    });
    socket.setTimeout(15000, () => socket.destroy(new Error('tempo esgotado ao conectar')));
    socket.on('error', reject);
  });
}

export interface ResultadoCadeia {
  corrigido: boolean;
  intermediario?: string;
}

export async function completarCadeia(
  endereco: string,
  raizesPem: readonly string[] = tls.rootCertificates
): Promise<ResultadoCadeia> {
  const url = new URL(endereco);
  const host = url.hostname;
  const porta = Number(url.port) || 443;
  const caAtual = (https.globalAgent.options.ca as string[] | undefined) ?? [...raizesPem];

  // 1. Se a conexão normal já funciona, não há nada a fazer
  try {
    await conectar(host, porta, { ca: caAtual });
    return { corrigido: false };
  } catch (erro) {
    if ((erro as { code?: string }).code !== 'UNABLE_TO_VERIFY_LEAF_SIGNATURE') throw erro;
  }

  // 2. Lê o certificado do site (só a apresentação do servidor, nada é enviado)
  const certSite = await conectar(host, porta, { rejectUnauthorized: false });
  const folha = new X509Certificate(certSite.raw);
  const enderecosAia = certSite.infoAccess?.['CA Issuers - URI'] ?? [];
  if (enderecosAia.length === 0) {
    throw new Error('o certificado do site não informa onde baixar o intermediário');
  }

  // 3. Baixa o intermediário
  const resposta = await fetch(enderecosAia[0]!);
  if (!resposta.ok) throw new Error(`não foi possível baixar o intermediário (${resposta.status})`);
  const bytes = Buffer.from(await resposta.arrayBuffer());
  const texto = bytes.toString('latin1');
  const intermediario = new X509Certificate(texto.includes('-----BEGIN CERTIFICATE-----') ? texto : bytes);

  // 4. Confere: o intermediário assinou o site e foi assinado por uma raiz confiável
  if (!folha.checkIssued(intermediario) || !folha.verify(intermediario.publicKey)) {
    throw new Error('o intermediário baixado não corresponde ao certificado do site');
  }
  const agora = new Date();
  if (new Date(intermediario.validFrom) > agora || new Date(intermediario.validTo) < agora) {
    throw new Error('o intermediário baixado está fora da validade');
  }
  const raiz = raizesPem
    .map((pem) => new X509Certificate(pem))
    .find((r) => intermediario.checkIssued(r) && intermediario.verify(r.publicKey));
  if (!raiz) {
    throw new Error('o intermediário baixado não foi assinado por nenhuma autoridade confiável');
  }

  // 5. Usa raízes + intermediário nas próximas requisições e confere de novo
  const novaCa = [...raizesPem, intermediario.toString()];
  await conectar(host, porta, { ca: novaCa });
  https.globalAgent.options.ca = novaCa;

  return { corrigido: true, intermediario: intermediario.subject.replace(/\n/g, ', ') };
}
