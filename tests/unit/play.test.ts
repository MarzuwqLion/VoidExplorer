import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const bat = readFileSync('Play Sojourner.bat', 'latin1'), page = readFileSync('play/Sojourner.html', 'utf8');

describe('playing without installing anything', () => {
  it('the batch file is plain text with Windows line ends', () => {
    expect(bat.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
    expect(bat).toMatch(/^[\x20-\x7e\r\n]*$/);
    expect(bat.endsWith('\r\n')).toBe(true);
  });
  it('it opens the packed game next to it, and survives folder names like "VoidExplorer-main (1)"', () => {
    expect(bat).toContain('set "GAME=%~dp0play\\Sojourner.html"');
    // A bracket in the folder name would end a block early, so there are none; every use of the path is in quotes.
    const lines = bat.split('\r\n').filter((l) => !l.startsWith('rem'));
    for (const l of lines) expect(l).not.toMatch(/[()]\s*$/);
    for (const l of lines.filter((s) => s.includes('%GAME%'))) expect(l).toContain('"%GAME%"');
    for (const [, label] of bat.matchAll(/goto (\w+)/g)) expect(bat).toContain('\r\n:' + label + '\r\n');
  });
  it('the packed game is one page that needs no other file', () => {
    const head = page.replace(/<script type="module">[\s\S]*?<\/script>/g, '<script></script>').replace(/<style>[\s\S]*?<\/style>/g, '');
    expect(page.match(/<script/g)!.length).toBeGreaterThan(0);
    expect(head.match(/<script><\/script>/g)).toHaveLength(1);
    expect(head).not.toMatch(/\ssrc=/);
    expect(head.match(/href="(?!data:)/g)).toBeNull();
    expect(head).toContain('<canvas id="view">');
  });
});
