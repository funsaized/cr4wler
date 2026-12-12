import { build } from 'esbuild';
import { mkdir, cp, readFile, rm, writeFile } from 'node:fs/promises';
await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
// Both standalone pages serve the same settings, with no runtime fetch.
const settings = await readFile('public/settings.html', 'utf8');
await cp('public', 'dist', { recursive: true, filter: (path) => !path.endsWith('settings.html') });
for (const page of ['playground', 'reference']) {
  const path = `dist/${page}.html`;
  const html = await readFile(path, 'utf8');
  await writeFile(path, html.replace('<!-- settings -->', settings));
}
await cp('LICENSE', 'dist/LICENSE');
await cp('PRIVACY.md', 'dist/PRIVACY.md');
await build({
  entryPoints: ['src/content.ts', 'src/popup.ts', 'src/playground.ts'],
  outdir: 'dist',
  bundle: true,
  format: 'iife',
  target: 'chrome105',
  minify: true,
  legalComments: 'none',
});
console.log('Built dist/ — load this directory unpacked.');
