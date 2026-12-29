// Updates web/dsm-theme from DSMthemes: from the folder in DSMTHEMES_DIR, or else from the
// tag v1, which it clones with your GitHub login.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = 'https://github.com/ucsd-dsm/DSMthemes.git';
const CLONE = ['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth=1', '--branch=v1'];
const run = (command, ...args) => execFileSync(command, args, { stdio: 'inherit' });

const local = process.env.DSMTHEMES_DIR;
const source = local || mkdtempSync(join(tmpdir(), 'dsmthemes-'));
try {
  if (!local) run('git', ...CLONE, REPO, source);
  const copy = join(source, 'inst', 'web', 'copy.mjs');
  if (!existsSync(copy)) {
    throw new Error(`No inst/web/copy.mjs in ${local || 'v1'}: DSMthemes 1.3.0 or later has it.`);
  }
  run(process.execPath, copy, '--to', 'web/dsm-theme', 'nbdc');
} catch (error) {
  console.error(`web/dsm-theme is not updated. ${error.message}`);
  process.exitCode = 1;
} finally {
  if (!local) rmSync(source, { recursive: true, force: true });
}
