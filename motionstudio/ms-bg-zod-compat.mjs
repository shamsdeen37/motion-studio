// Motion Studio temporary compatibility patch for @imgly/background-removal 1.7.0.
// Run from package hooks after a clean install. Never changes your database,
// source templates, or user projects. Refuses unknown dependency versions/files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.join(root, 'node_modules', '@imgly', 'background-removal');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const pkgManifest = path.join(pkg, 'package.json');
if (read(pkgManifest).version !== '1.7.0') throw Error('Background removal version changed; review/remove this compatibility patch.');
const requireFromBg = createRequire(pkgManifest);
if (read(requireFromBg.resolve('zod/package.json')).version !== '4.6.7') throw Error('Expected patched Zod 4.6.7. Check npm overrides and reinstall.');
const replacements = [
  ['z.function().args(z.string(), z.number(), z.number()).returns(z.void())',
   'z.custom((value) => typeof value === "function").transform((value) => z.function({ input: [z.string(), z.number(), z.number()], output: z.void() }).implement(value))'],
  [').default("medium"),', ').prefault("medium"),'],
  ['  }).default({})\n}).default({}).transform((config) => {',
   '  }).prefault({})\n}).prefault({}).transform((config) => {']
];
const targets = [
  ['index.mjs', '1bac0a7afd5d6a32bca8032f5e14f292e9b800fee3f2e9931fe79ee70bd9a7fd', '60173cdca5883b4e776ec0d0076cf47419d8bdf1d477fa1da405e326aa0e5647'],
  ['index.cjs', 'e347c1d513412a7f037adec2e860219f5b8dae4c4483f061b42af82b66edf6c3', '3158ff843928d707bda714fef176f7ea8dc68774e8e707a677f660c6a9652d2d']
];
const pending = [];
for (const [name, before, after] of targets) {
  const file = path.join(pkg, 'dist', name);
  if (!fs.lstatSync(file).isFile()) throw Error('Unexpected dependency path: ' + name);
  const original = fs.readFileSync(file);
  if (hash(original) === after) continue;
  if (hash(original) !== before) throw Error('Unknown dependency contents: ' + name + '. Do not force-patch; reinstall or review.');
  let code = original.toString('utf8');
  // The package bundles a second copy of Zod 3. Remove that complete
  // verified section; an npm override alone cannot replace embedded code.
  const begin = '// ../../node_modules/.pnpm/zod@3.24.2/node_modules/zod/lib/index.mjs\n';
  const end = '// package.json\n';
  const a = code.indexOf(begin), b = code.indexOf(end, a);
  if (a < 0 || b <= a || code.split(begin).length !== 2 || code.split(end).length !== 2) {
    throw Error('Embedded Zod section not recognised: ' + name);
  }
  const external = name.endsWith('.mjs') ? 'import { z } from "zod";\n\n' : 'var { z } = require("zod");\n\n';
  code = code.slice(0, a) + '// Motion Studio compatibility: use the installed patched Zod.\n' + external + code.slice(b);
  for (const [from,to] of replacements) {
    if (code.split(from).length !== 2) throw Error('Unexpected schema source: ' + name);
    code = code.replace(from,to);
  }
  code = code.replace('//# sourceMappingURL=' + name + '.map', '// Source map omitted because this local compatibility patch changes the package.');
  if (hash(code) !== after) throw Error('Patch output integrity check failed: ' + name);
  pending.push([file,code,after]);
}
// Validate both before writing either. Same-directory atomic replace; safe to rerun.
for (const [file,code,after] of pending) {
  const temp = file + '.ms-' + crypto.randomUUID();
  try {
    fs.writeFileSync(temp, code, { flag:'wx' });
    fs.renameSync(temp,file);
  } finally {
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
  if (hash(fs.readFileSync(file)) !== after) throw Error('Patch write verification failed: ' + file);
}
console.log('Motion Studio: background-removal Zod 4 compatibility verified (' + pending.length + ' files patched).');
