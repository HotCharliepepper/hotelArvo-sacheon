import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'dist-search');
const origin = 'https://arvosacheon.com';
const searchOpen = process.env.CONTEXT === 'production' && process.env.ARVO_SEARCH_OPEN === '1';
// Set ARVO_SEARCH_OPEN=1 in production only AFTER explicit public-release approval.
// Preview/source stays closed. robots/noindex is not access control.
const entryFiles = ['index.html', 'styles.css', 'data.js', 'site-config.js', 'app.js'];
const sources = Object.fromEntries(entryFiles.map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
const original = sources['index.html'];
const closedMeta = '<meta content="noindex,nofollow,noarchive" name="robots"/>';
if (original.split(closedMeta).length !== 2) throw new Error('Expected exactly one source robots guard; review source before release.');
let html = original.replaceAll('https://arvosacheon.netlify.app/', origin + '/');
const headerSource = fs.readFileSync(path.join(root, '_headers'), 'utf8');
if (!/^\s*X-Robots-Tag:\s*noindex, nofollow, noarchive\s*$/mi.test(headerSource)) throw new Error('Expected source X-Robots-Tag guard.');
let headers = headerSource;
if (searchOpen) {
  html = html.replace(closedMeta, '<meta content="index,follow" name="robots"/>');
  html = html.replace('R5.5 · 내부 검토용 / 공개 미승인', 'ARVO HOTEL · SACHEON');
  headers = headerSource.split(/\r?\n/).filter(line => !/^\s*X-Robots-Tag:/i.test(line)).join('\n');
}
const assets = [...new Set(Object.values(sources).flatMap(s => s.match(/assets\/[A-Za-z0-9_.\/-]+/g) || []))].sort();
const publicFiles = [...entryFiles, ...assets];
// Publish only the page's referenced assets, not the whole repository.
// Preserve existing site-verification files if present.
for (const file of fs.readdirSync(root)) {
  if (/^(?:naver[a-f0-9]+\.html|google[a-f0-9]+\.html|BingSiteAuth\.xml)$/i.test(file) && fs.statSync(path.join(root,file)).isFile()) publicFiles.push(file);
}
for (const file of publicFiles) {
  if (file.includes('..') || !fs.statSync(path.join(root, file)).isFile()) throw new Error('Missing or invalid public file: ' + file);
}
fs.rmSync(out, {recursive:true, force:true});
fs.mkdirSync(out, {recursive:true});
for (const file of publicFiles) {
  const target = path.join(out, file);
  fs.mkdirSync(path.dirname(target), {recursive:true});
  if (file === 'index.html') fs.writeFileSync(target, html);
  else fs.copyFileSync(path.join(root,file), target);
}
fs.writeFileSync(path.join(out,'_headers'), headers);
fs.writeFileSync(path.join(out,'robots.txt'), searchOpen
  ? 'User-agent: *\nAllow: /\nSitemap: ' + origin + '/sitemap.xml\n'
  : 'User-agent: *\nDisallow: /\n');
if (searchOpen) {
  fs.writeFileSync(path.join(out,'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>' + origin + '/</loc></url>\n</urlset>\n');
  fs.writeFileSync(path.join(out,'_redirects'), 'https://arvosacheon.netlify.app/* ' + origin + '/:splat 301!\nhttps://www.arvosacheon.com/* ' + origin + '/:splat 301!\n');
}
console.log('ARVO build: ' + (searchOpen ? 'APPROVED PRODUCTION SEARCH OPEN' : 'SEARCH CLOSED') + '; ' + publicFiles.length + ' allowlisted source files.');
