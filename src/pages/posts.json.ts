import { getPosts, fmtDate } from '../lib/posts';
export async function GET() {
  const posts = await getPosts();
  const body = { updated: new Date().toISOString(), posts: posts.map(p => ({
    slug: p.data.slug, title: p.data.title, desc: p.data.desc, date: fmtDate(p.data.date),
    category: p.data.category, tags: p.data.tags, readMins: p.data.readMins, words: p.data.words,
  })) };
  return new Response(JSON.stringify(body, null, 1), { headers: { 'Content-Type': 'application/json' } });
}
