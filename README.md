# Nothing

Reverse engineering notes. Built with [Astro](https://astro.build), deployed to GitHub Pages via GitHub Actions.

## Write a new post

```bash
npm run new -- "My Post Title"
```

Edit the created file in `src/content/posts/` (Markdown + frontmatter), then commit and push.

## Develop

```bash
npm install
npm run dev     # local preview
npm run build   # build to dist/ (+ Pagefind search index)
```

## Deploy

Push to `main`. GitHub Actions builds and deploys. One-time setup:
repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
