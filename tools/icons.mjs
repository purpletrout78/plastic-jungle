// Takes the pictures of the menus again and saves them in src/icons.json: node tools/icons.mjs [url of the dev server]
import { chromium } from 'playwright'; import { writeFileSync } from 'fs';
const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage(); await p.goto(process.argv[2] ?? 'http://localhost:5173/'); await p.waitForFunction(() => window.takeIcons && document.querySelector('button.huge'), null, { timeout: 60000 });
const list = await p.evaluate(async () => Promise.all((await window.takeIcons()).map(async (s) => { if (!s) return ''; const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.92); })));
writeFileSync('src/icons.json', JSON.stringify(list, null, 1)); console.log(list.length, 'pictures,', Math.round(JSON.stringify(list).length / 1024), 'KB'); await b.close(); process.exit(0);
