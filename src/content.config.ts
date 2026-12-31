import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
export const collections = { posts: defineCollection({ loader: glob({pattern:'*.md', base:'./src/content/posts'}), schema: z.object({ order:z.number(), title:z.string(), desc:z.string(), date:z.coerce.date(), category:z.string(), tags:z.array(z.string()), words:z.number(), readMins:z.number(), slug:z.string() }) }) };
