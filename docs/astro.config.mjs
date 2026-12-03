import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import mermaid from 'astro-mermaid';

export default defineConfig({
  site: 'https://mucsi96.github.io',
  base: '/opencode-copilot-bridge',
  integrations: [
    // has to come before starlight so ```mermaid blocks aren't turned into plain code
    mermaid({ autoTheme: true }),
    starlight({
      title: 'Copilot Bridge',
      description: 'Use your GitHub Copilot setup in OpenCode without copying anything.',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/mucsi96/opencode-copilot-bridge' },
      ],
      customCss: ['./src/styles/custom.css'],
      editLink: {
        baseUrl: 'https://github.com/mucsi96/opencode-copilot-bridge/edit/main/docs/',
      },
      sidebar: [
        { label: 'Installing', slug: 'guides/install' },
        { label: 'How it works', slug: 'guides/how-it-works' },
        { label: 'What gets loaded', slug: 'guides/features' },
      ],
    }),
  ],
});
