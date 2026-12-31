import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(), desc: z.string(), date: z.coerce.date(),
    category: z.string(), tags: z.array(z.string()).default([]),
    words: z.number().default(0), readMins: z.number().default(1), slug: z.string(), order: z.number().default(99),
  }),
});
export const collections = { posts };
