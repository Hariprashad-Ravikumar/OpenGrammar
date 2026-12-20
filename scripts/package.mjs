// Builds dist/opengrammar-<version>.zip with only the files Chrome needs.
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const { version } = JSON.parse(readFileSync('manifest.json', 'utf8'));
mkdirSync('dist', { recursive: true });
const out = `dist/opengrammar-${version}.zip`;
rmSync(out, { force: true });
execFileSync('zip', ['-r', '-q', out, 'manifest.json', 'icons', 'src', 'LICENSE'], { stdio: 'inherit' });
console.log(`Wrote ${out}`);
