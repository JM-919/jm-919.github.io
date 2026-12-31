import rss from '@astrojs/rss';
import { getPosts } from '../lib/posts';
export async function GET(context:any) {
  const posts = await getPosts();
  return rss({
    title: 'Nothing — Reverse Engineering Notes',
    description: 'Notes on Android reverse engineering, licensing algorithm analysis, patch mods, and all kinds of tinkering.',
    site: context.site,
    items: posts.map(p => ({ title: p.data.title, description: p.data.desc, pubDate: p.data.date, link: `/posts/${p.data.slug}.html`, categories: [p.data.category, ...p.data.tags] })),
  });
}
