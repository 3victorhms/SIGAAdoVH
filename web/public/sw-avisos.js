// Parte do service worker que trata o toque nos avisos de nota nova (ver web/src/avisos.ts):
// abre o app em Hoje, nas novidades, reaproveitando a janela que já estiver aberta.
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = new URL((evento.notification.data && evento.notification.data.url) || '/', self.location.origin).href;
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
      for (const janela of janelas) {
        if (new URL(janela.url).origin === self.location.origin && 'focus' in janela) {
          return janela.focus().then((j) => (j && 'navigate' in j ? j.navigate(destino) : j));
        }
      }
      return self.clients.openWindow(destino);
    })
  );
});
