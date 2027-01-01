import { defineConfig } from 'astro/config';
export default defineConfig({
  site: 'https://felixdsh2.eu.cc',
  build: { format: 'file' },
  markdown: {
    syntaxHighlight: { type: 'shiki', excludeLangs: ['mermaid'] },
    shikiConfig: { theme: 'css-variables', wrap: false },
    smartypants: false,
  },
});
