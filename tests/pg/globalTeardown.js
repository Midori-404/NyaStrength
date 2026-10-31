const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function globalTeardown() {
  const pg = globalThis.__NYA_PG__;
  if (!pg) return;
  const ctl = path.join(pg.bin, 'pg_ctl');
  const args = ['-D', pg.data, '-m', 'immediate', '-w', 'stop'];
  try {
    if (pg.root) execFileSync('runuser', ['-u', 'postgres', '--', ctl, ...args], { stdio: 'pipe' });
    else execFileSync(ctl, args, { stdio: 'pipe' });
  } finally {
    fs.rmSync(pg.dir, { recursive: true, force: true });
  }
};
