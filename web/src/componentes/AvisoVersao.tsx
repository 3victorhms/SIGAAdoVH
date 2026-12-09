import { useRegisterSW } from 'virtual:pwa-register/react';

/** Quando sai uma versão nova do app, avisa e deixa o aluno escolher a hora de atualizar. */
export function AvisoVersao() {
  const {
    needRefresh: [temNova, setTemNova],
    updateServiceWorker
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      // Procura versão nova de hora em hora (o app instalado pode ficar aberto por dias).
      if (registro) setInterval(() => void registro.update(), 60 * 60 * 1000);
    }
  });
  if (!temNova) return null;
  return (
    <div className="aviso-versao nao-imprimir" role="status">
      <span>Tem uma versão nova do app.</span>
      <button type="button" className="botao" onClick={() => void updateServiceWorker(true)}>
        Atualizar
      </button>
      <button type="button" className="botao secundario" onClick={() => setTemNova(false)}>
        Depois
      </button>
    </div>
  );
}
