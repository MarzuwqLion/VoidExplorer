// Packs the production build in dist/ into one page, play/Sojourner.html. It opens by double-click, straight from
// the disk: no server, no internet and nothing to install. "Play Sojourner.bat" opens it.
// Run it with: npm run build:play
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), out = join(root, 'play');
const packed = [];
const read = (file) => {
  packed.push(file);
  return readFileSync(join(dist, file), 'utf8');
};
const stop = (why) => {
  console.error('one-file: ' + why);
  process.exit(1);
};

let page = readFileSync(join(dist, 'index.html'), 'utf8');
// The new text comes from functions, so that "$&" and the like in the code are left alone.
page = page.replace(/<script type="module"[^>]* src="\.\/([^"]+)"[^>]*><\/script>/g, (_, file) => {
  const code = read(file);
  // Either of these inside the code could end the script early.
  if (code.includes('<!--')) stop(file + ' contains "<!--"');
  return '<script type="module">' + code.replace(/<\/(script)/gi, '<\\/$1') + '</script>';
});
page = page.replace(/<link rel="stylesheet"[^>]* href="\.\/([^"]+)"[^>]*>/g, (_, file) => '<style>' + read(file) + '</style>');

// A page that still needs another file would work here and fail on someone else's computer.
const left = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => join(f.parentPath, f.name).slice(dist.length + 1).replaceAll('\\', '/'))
  .filter((f) => f !== 'index.html' && !packed.includes(f));
if (left.length) stop('not packed: ' + left.join(', '));
if (!packed.some((f) => f.endsWith('.js'))) stop('no script found in dist/index.html');

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'Sojourner.html'), page);
console.log('play/Sojourner.html, ' + (page.length / 1e6).toFixed(1) + ' MB, from ' + packed.join(' and '));
