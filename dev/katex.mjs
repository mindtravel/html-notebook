// Takes KaTeX over into src/katex, its fonts within its style sheet: npm pack katex && tar xzf katex-*.tgz && node dev/katex.mjs package
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const from = process.argv[2], to = new URL('../src/katex/', import.meta.url), { version } = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'));
const css = readFileSync(join(from, 'dist/katex.min.css'), 'utf8').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^;}]*/g, (_, font) => `src:url(data:font/woff2;base64,${readFileSync(join(from, 'dist', font)).toString('base64')}) format("woff2")`);
// A long formula is scrolled in its place, and does not widen the page.
writeFileSync(new URL('katex.css', to), `/*! KaTeX ${version}, MIT License, https://katex.org */\n${css}\n.katex-display{overflow:auto hidden;padding:2px 0}\n`);
copyFileSync(join(from, 'dist/katex.min.js'), new URL('katex.cjs', to));
copyFileSync(join(from, 'LICENSE'), new URL('LICENSE', to));
