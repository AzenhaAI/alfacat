import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// AlfaCat is served from https://azenha.ai/alfacat (static, EOD data).
// AC_BASE moves a build to another path, so a trial version can sit beside the
// live one without replacing it.
export default defineConfig({
  site: 'https://azenha.ai',
  base: process.env.AC_BASE || '/alfacat',
  trailingSlash: 'ignore',
  // /news/ is a 301 to the landing page, kept so old links still land. Astro
  // writes it as a noindex meta-refresh page, and the sitemap integration lists
  // it like any other — which tells Google to index a page that says not to.
  integrations: [sitemap({ filter: (page) => !/\/news\/?$/.test(page) })],
});
