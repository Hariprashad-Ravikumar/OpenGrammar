// Checks that manifest.json is valid MV3 and that every file it points to exists.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
const problems = [];
const need = (path, why) => {
  if (!existsSync(join(root, path))) problems.push(`${why}: ${path} is missing`);
};

if (manifest.manifest_version !== 3) problems.push('manifest_version must be 3');
if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) problems.push(`version "${manifest.version}" is not a valid Chrome version`);
if ((manifest.description || '').length > 132) problems.push('description is longer than 132 characters');
for (const [size, p] of Object.entries(manifest.icons || {})) need(p, `icon ${size}`);
for (const p of Object.values((manifest.action && manifest.action.default_icon) || {})) need(p, 'action icon');
need(manifest.action.default_popup, 'popup');
need(manifest.background.service_worker, 'service worker');
need(manifest.options_ui.page, 'options page');
for (const cs of manifest.content_scripts || []) for (const p of cs.js || []) need(p, 'content script');

// Every module the content script imports must be web accessible.
const war = (manifest.web_accessible_resources || []).flatMap((w) => w.resources);
const covered = (file) => war.some((pattern) => new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '[^/]*') + '$').test(file));
const seen = new Set();
const walk = (file) => {
  if (seen.has(file)) return;
  seen.add(file);
  need(file, 'module');
  if (!existsSync(join(root, file))) return;
  if (!covered(file)) problems.push(`${file} is imported by the content script but is not in web_accessible_resources`);
  const src = readFileSync(join(root, file), 'utf8');
  for (const m of src.matchAll(/^import[^'"]*['"](\.[^'"]+)['"]/gm)) walk(join(dirname(file), m[1]).replace(/\\/g, '/'));
};
walk('src/content/main.js');

if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join('\n'));
  process.exit(1);
}
console.log(`manifest.json looks good (${seen.size} content modules checked).`);
