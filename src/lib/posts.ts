import { getCollection } from 'astro:content';
export async function getPosts() {
  const all = await getCollection('posts');
  return all.sort((a,b)=> a.data.order-b.data.order);
}
export const fmtDate = (d:Date)=> d.toISOString().slice(0,10);
export const postUrl = (slug:string,prefix='')=> `${prefix}posts/${slug}.html`;
