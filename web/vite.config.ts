/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Data da compilação: aparece em "Sobre" e vai junto num relato de problema.
  define: { __VERSAO__: JSON.stringify(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })) },
  plugins: [
    react(),
    // App instalável (tela inicial do celular, janela própria no computador).
    // O service worker guarda só os arquivos da interface; os dados do SIGAA nunca ficam em cache nele.
    VitePWA({
      // A versão nova espera o aluno tocar em "Atualizar" (não troca a tela no meio do uso).
      registerType: 'prompt',
      includeAssets: ['icone.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'SIGAA do VH',
        short_name: 'SIGAA do VH',
        description: 'Interface não oficial para o SIGAA do CEFET-MG (campus Timóteo).',
        lang: 'pt-BR',
        theme_color: '#0f1117',
        background_color: '#0f1117',
        display: 'standalone',
        start_url: '/',
        // Atalhos ao segurar o ícone do app instalado (Android e computador; o iPhone não mostra).
        // Sem sessão, a tela de login leva de volta ao atalho depois de entrar.
        shortcuts: [
          { name: 'Hoje', url: '/hoje', description: 'Aulas de hoje e novidades' },
          { name: 'Horário', url: '/horario', description: 'Horário da semana' },
          { name: 'Boletim', url: '/boletim', description: 'Notas e faltas' },
          { name: 'Mapa do campus', short_name: 'Mapa', url: '/mapa', description: 'Prédios e salas do campus' }
        ],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // Toque no aviso de nota nova abre o app em Hoje (web/public/sw-avisos.js).
        importScripts: ['sw-avisos.js']
      }
    })
  ],
  server: {
    port: 5173,
    // Em desenvolvimento, /api vai para o servidor Node (porta 3001).
    proxy: { '/api': 'http://localhost:3001' }
  },
  test: {
    environment: 'jsdom'
  }
});
