// Local preview of docs/ — no dependencies. Usage: node scripts/serve.mjs [port]
// Serves under /toronto-islamic-centre-website/ too, so the GitHub Pages
// project subpath can be checked locally.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const PORT = Number(process.argv[2]) || 8080;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  p = p.replace(/^\/toronto-islamic-centre-website(?=\/|$)/, '') || '/';
  let file = join(DOCS, normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(readFileSync(join(DOCS, '404.html'))); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(PORT, () => console.log(`Preview: http://localhost:${PORT}/  (subpath: http://localhost:${PORT}/toronto-islamic-centre-website/)`));
