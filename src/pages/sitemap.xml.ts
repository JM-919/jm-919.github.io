import { getPosts, fmtDate } from '../lib/posts';
export async function GET() {
  const posts = await getPosts();
  const pages = ['', 'archive.html', 'tags.html', 'categories.html', 'about.html', 'contact.html', 'friends.html'];
  const urls = [
    ...pages.map(p => `  <url><loc>https://felixdsh2.eu.cc/${p}</loc></url>`),
    ...posts.map(p => `  <url><loc>https://felixdsh2.eu.cc/posts/${p.data.slug}.html</loc><lastmod>${fmtDate(p.data.date)}</lastmod></url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml' } });
}
