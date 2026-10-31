/**
 * Starts a throwaway PostgreSQL server for the sync tests, unless TEST_DATABASE_URL already
 * points at one (a server where the tests may create and drop databases).
 *
 * Looks for the Postgres binaries (pg_config --bindir, then /usr/lib/postgresql/<v>/bin).
 * When none are found the Postgres tests are skipped with a notice, so `npm test` still works
 * on machines without Postgres. Running as root, the server runs as the `postgres` user.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function findBinDir() {
  const fromConfig = spawnSync('pg_config', ['--bindir'], { encoding: 'utf8' });
  if (fromConfig.status === 0) {
    const dir = fromConfig.stdout.trim();
    if (fs.existsSync(path.join(dir, 'initdb'))) return dir;
  }
  const base = '/usr/lib/postgresql';
  if (!fs.existsSync(base)) return null;
  const versions = fs
    .readdirSync(base)
    .filter((v) => fs.existsSync(path.join(base, v, 'bin', 'initdb')))
    .sort((a, b) => Number(b) - Number(a));
  return versions.length ? path.join(base, versions[0], 'bin') : null;
}

module.exports = async function globalSetup() {
  if (process.env.TEST_DATABASE_URL) return;
  const bin = findBinDir();
  if (!bin) {
    process.env.PG_TESTS_SKIPPED = 'PostgreSQL binaries not found';
    return;
  }
  const root = process.getuid && process.getuid() === 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nyastrength-pg-'));
  const data = path.join(dir, 'data');
  const port = 55000 + Math.floor(Math.random() * 5000);
  const run = (cmd, args) => {
    const full = path.join(bin, cmd);
    if (root) execFileSync('runuser', ['-u', 'postgres', '--', full, ...args], { stdio: 'pipe' });
    else execFileSync(full, args, { stdio: 'pipe' });
  };
  if (root) execFileSync('chown', ['-R', 'postgres', dir]);
  run('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-sync', '-E', 'UTF8']);
  run('pg_ctl', [
    '-D',
    data,
    '-l',
    path.join(dir, 'log'),
    '-w',
    '-o',
    `-p ${port} -k ${dir} -c listen_addresses=localhost -c fsync=off -c synchronous_commit=off -c full_page_writes=off`,
    'start',
  ]);
  process.env.TEST_DATABASE_URL = `postgres://postgres@localhost:${port}/postgres`;
  globalThis.__NYA_PG__ = { bin, data, dir, root };
};
