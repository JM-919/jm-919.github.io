# Nothing

Reverse engineering notes. CRT terminal theme (phosphor default; lime / amber / mono switchable in the title bar or via the shell `theme` command). Built with [Astro](https://astro.build).

## Write a new post

```bash
npm run new -- "My Post Title"
```

Edit the created file in `src/content/posts/` (Markdown + frontmatter), then commit and push.

## Develop

```bash
npm install
npm run dev     # local preview
npm run build   # build to dist/
```

## Deploy

Push to `main`. GitHub Actions builds and deploys. One-time setup:
repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
