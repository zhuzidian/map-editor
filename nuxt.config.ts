export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  ssr: false,
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],
  colorMode: {
    preference: 'light',
    fallback: 'light',
    storageKey: 'pgm-map-editor-color-mode',
  },
  ui: {
    fonts: false,
  },
  app: {
    head: {
      title: 'PGM 地图编辑器',
      htmlAttrs: { lang: 'zh-CN' },
    },
  },
})
