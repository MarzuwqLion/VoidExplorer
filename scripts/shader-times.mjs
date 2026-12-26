// Times every shader program of the game in Microsoft's shader compiler (fxc), the one Chrome uses on Windows.
//
// Why: on Windows, Chrome turns each WebGL program into Direct3D code and compiles it with fxc. That compiler copies
// every function into its caller and every loop out pass by pass, and its time grows far faster than the program.
// One program that painted all surface textures took it 195 seconds, and Chrome froze before the first picture.
// Linux, Macs and phones never use fxc, so no other test here can see this. Run this after changing any shader that
// paints a texture.
//
// It is a stand-in: shaders are converted with glslang and SPIRV-Cross, where Chrome uses its own converter (ANGLE).
// It shows which programs are heavy and by how much, not the exact seconds on a given PC.
//
// Needs:
//   - the game running: `npm run dev` (http://localhost:5173/) or `npm run preview`
//   - `wine`, `glslangValidator` and `spirv-cross` on the PATH (Ubuntu: apt install wine64 glslang-tools spirv-cross)
//   - fxc.exe and d3dcompiler_47.dll (x64) from the Windows SDK in a folder named by FXC_DIR. Both are in the NuGet
//     package Microsoft.Windows.SDK.CPP under c/bin/<version>/x64/. They are Microsoft's: do not commit them.
// Run: FXC_DIR=/path/to/folder node scripts/shader-times.mjs [url] [quality]
// Set CHROME_PATH if Playwright cannot find its own browser, LIMIT_S to change what counts as too slow, and GIVE_UP_S
// to change how long one program may take before it is stopped (both in seconds).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:5173/', quality = process.argv[3] ?? 'medium';
const fxcDir = process.env.FXC_DIR, limit = Number(process.env.LIMIT_S ?? 3), giveUp = Number(process.env.GIVE_UP_S ?? 300);
const stop = (why) => {
  console.error('shader-times: ' + why);
  process.exit(2);
};
if (!fxcDir || !existsSync(join(fxcDir, 'fxc.exe')) || !existsSync(join(fxcDir, 'd3dcompiler_47.dll'))) stop('set FXC_DIR to a folder holding fxc.exe and d3dcompiler_47.dll (see the top of this file)');
for (const tool of ['wine', 'glslangValidator', 'spirv-cross']) if (spawnSync('which', [tool]).status !== 0) stop(tool + ' is not on the PATH');

// 1. Play through every kind of scene and keep each different shader the game hands over, with where it first appeared.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.addInitScript(() => {
  const proto = WebGL2RenderingContext.prototype, source = proto.shaderSource, create = proto.createShader, kind = new WeakMap();
  window.__shaders = [];
  window.__where = 'start-up';
  proto.createShader = function (type) {
    const s = create.call(this, type);
    kind.set(s, type === this.FRAGMENT_SHADER ? 'frag' : 'vert');
    return s;
  };
  proto.shaderSource = function (s, src) {
    window.__shaders.push({ kind: kind.get(s), src, where: window.__where });
    return source.call(this, s, src);
  };
});
const up = (id) => page.waitForFunction((id) => window.__game?.ready?.() && window.__game.scene() === id, id, { timeout: 240000 });
await page.goto(`${url}?debug=1&quality=${quality}`);
await up('title');
for (const [id, opts] of [['bridge', {}], ['systemMap', {}], ['planet', { planet: 'amara', instant: true }], ['planet', { planet: 'korr', instant: true }]]) {
  const tag = opts.planet ?? id;
  await page.evaluate(([id, opts, tag]) => ((window.__where = tag), void window.__game.goto(id, opts)), [id, opts, tag]);
  await page.waitForTimeout(1500);
  await up(id);
  await page.waitForTimeout(5000);
}
const sent = await page.evaluate(() => window.__shaders);
await browser.close();
const first = new Map();
for (const s of sent) if (!first.has(s.src)) first.set(s.src, s);
const shaders = [...first.values()];
console.log(`${sent.length} shaders sent, ${shaders.length} different. Compiling each with fxc...`);

// 2. Convert each to Direct3D's language and time fxc on it, one at a time so the times are clean.
const work = mkdtempSync(join(tmpdir(), 'shader-times-'));
const env = { HOME: work, PATH: process.env.PATH, WINEPREFIX: join(work, 'prefix'), WINEDEBUG: '-all', WINEDLLOVERRIDES: 'mscoree,mshtml=' };
const run = (cmd, args, ms) =>
  new Promise((done) => {
    // Output goes nowhere: Wine's helper process would otherwise hold a pipe open long after the compiler is done.
    const p = spawn(cmd, args, { cwd: work, env, stdio: 'ignore' }), timer = setTimeout(() => p.kill('SIGKILL'), ms);
    p.on('exit', (code) => (clearTimeout(timer), done(code)));
  });
await run('wineserver', ['-p'], 60000);
await run('wine', ['cmd', '/c', 'exit'], 120000);
const rows = [];
for (const [n, s] of shaders.entries()) {
  const base = join(work, String(n).padStart(3, '0')), src = `${base}.${s.kind}`, row = { n, kind: s.kind, where: s.where, chars: s.src.length, seconds: null, note: '' };
  rows.push(row);
  // glslang wants a later version line and trips over one name; SPIRV-Cross cannot write point sprites. Neither changes the weight of a program.
  writeFileSync(src, s.src.replace('#version 300 es', '#version 310 es').replace(/\baverage\b/g, 'average_').replace(/gl_PointSize *=[^;]*;/g, '').replace(/gl_PointCoord/g, 'vec2(0.5)'));
  if (spawnSync('glslangValidator', ['-G', '--auto-map-locations', '--auto-map-bindings', '-S', s.kind, '-o', base + '.spv', src]).status !== 0) row.note = 'glslang could not read it';
  else if (spawnSync('spirv-cross', ['--hlsl', '--shader-model', '50', '--remove-unused-variables', base + '.spv', '--output', base + '.hlsl']).status !== 0) row.note = 'SPIRV-Cross could not convert it';
  if (row.note) continue;
  // Pack texture and sampler slots from 0, as a real driver would.
  let hlsl = readFileSync(base + '.hlsl', 'utf8');
  for (const slot of 'ts') {
    const seen = new Map();
    hlsl = hlsl.replace(new RegExp(`register\\(${slot}(\\d+)\\)`, 'g'), (_, k) => `register(${slot}${seen.get(k) ?? (seen.set(k, seen.size), seen.size - 1)})`);
  }
  writeFileSync(base + '.hlsl', hlsl);
  // /O2 is the level Chrome asks for. File names are given without their folder: fxc would read a path that starts with
  // a slash as an option. Wine itself is sometimes slow to start, so a slow result is taken again and the better one kept.
  const name = String(n).padStart(3, '0'), args = [join(fxcDir, 'fxc.exe'), '/nologo', '/T', s.kind === 'frag' ? 'ps_5_0' : 'vs_5_0', '/E', 'main', '/O2', '/Fo', name + '.cso', name + '.hlsl'];
  const time = async () => {
    const from = performance.now();
    await run('wine', args, giveUp * 1000);
    return (performance.now() - from) / 1000;
  };
  let took = await time();
  if (took > limit && took < giveUp - 1) took = Math.min(took, await time());
  if (existsSync(base + '.cso') && statSync(base + '.cso').size > 0) row.seconds = took;
  else row.note = took >= giveUp - 1 ? `not done after ${giveUp} s` : 'fxc refused the converted code';
}
await run('wineserver', ['-k'], 30000);
rmSync(work, { recursive: true, force: true });

// 3. Report: by scene, then the slowest, then anything over the limit.
const timed = rows.filter((r) => r.seconds !== null), sum = (list) => list.reduce((a, r) => a + r.seconds, 0);
if (timed.length < rows.length / 2) stop(`only ${timed.length} of ${rows.length} programs could be timed (${[...new Set(rows.map((r) => r.note).filter(Boolean))].join('; ')}): the tools are not working`);
for (const where of [...new Set(rows.map((r) => r.where))]) {
  const here = timed.filter((r) => r.where === where);
  console.log(`${where.padEnd(10)} ${String(here.length).padStart(3)} programs, ${sum(here).toFixed(1).padStart(6)} s in all, slowest ${Math.max(0, ...here.map((r) => r.seconds)).toFixed(1)} s`);
}
console.log(`all        ${String(timed.length).padStart(3)} programs, ${sum(timed).toFixed(1).padStart(6)} s in all`);
console.log('Slowest: ' + [...timed].sort((a, b) => b.seconds - a.seconds).slice(0, 6).map((r) => `${r.seconds.toFixed(1)} s (${r.kind}, ${r.chars} characters, ${r.where})`).join('; '));
const skipped = rows.filter((r) => r.seconds === null && !r.note.startsWith('not done'));
if (skipped.length) console.log(`Not timed (${skipped.length}): ` + [...new Set(skipped.map((r) => r.note))].join('; '));
const slow = rows.filter((r) => (r.seconds ?? 0) > limit || r.note.startsWith('not done'));
for (const r of slow) console.log(`TOO SLOW: ${r.seconds === null ? r.note : r.seconds.toFixed(1) + ' s'} (${r.kind}, ${r.chars} characters, first used in ${r.where}). Starts with: ${shaders[r.n].src.split('\n').filter((l) => /^(uniform|varying)/.test(l) && !/viewMatrix|cameraPosition|isOrthographic/.test(l))[0] ?? ''}`);
if (slow.length) process.exit(1);
console.log(`No program takes fxc more than ${limit} s.`);
