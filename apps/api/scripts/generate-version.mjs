import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const outPath = path.join(root, 'src', 'version.json');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const base = pkg.version.split('-')[0];

function fromGit(args) {
  try {
    return execSync(`git ${args}`, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

const commit = process.env.ALMACEN_COMMIT?.trim() || fromGit('rev-parse --short HEAD') || 'unknown';
const builtAt =
  process.env.ALMACEN_BUILT_AT?.trim() || fromGit('show -s --format=%cI HEAD') || 'unknown';

const version = {
  version: `${base}-${commit}`,
  commit,
  builtAt,
};

fs.writeFileSync(outPath, `${JSON.stringify(version, null, 2)}\n`);
console.log(`Version generated: ${version.version}`);
