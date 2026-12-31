import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://felixdsh2.eu.cc',
  build: { format: 'file' },
  markdown: { syntaxHighlight: false, smartypants: false },
});
