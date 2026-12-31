import fs from 'node:fs';
const title = process.argv.slice(2).join(' ') || 'Untitled';
const date = new Date().toISOString().slice(0,10);
const slug = 'p-' + title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const file = `src/content/posts/${slug}.md`;
if (fs.existsSync(file)) { console.error('exists:', file); process.exit(1); }
fs.writeFileSync(file, `---\norder: 99\ntitle: ${JSON.stringify(title)}\ndesc: ""\ndate: ${date}\ncategory: "Tech Notes"\ntags: []\nwords: 0\nreadMins: 1\nslug: ${JSON.stringify(slug)}\n---\n\nWrite in Markdown here.\n`);
console.log('created', file);
