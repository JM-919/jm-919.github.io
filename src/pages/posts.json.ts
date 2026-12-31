import { getCollection } from 'astro:content';
import { postSlug } from '../lib/posts';
export async function GET(){const posts=(await getCollection('blog')).filter(p=>!p.data.draft).sort((a,b)=>b.data.date.valueOf()-a.data.date.valueOf());return new Response(JSON.stringify(posts.map(p=>({slug:postSlug(p),title:p.data.title,desc:p.data.description,date:p.data.date.toISOString().slice(0,10),tags:p.data.tags}))),{headers:{'Content-Type':'application/json'}});}
