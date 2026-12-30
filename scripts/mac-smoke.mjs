import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron as electron } from 'playwright';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const artifact = path.resolve(process.argv[2] || `release/netconf-client-${version}-mac-${process.arch}.dmg`);
const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
run('hdiutil', ['verify', artifact]);

const workspace = await mkdtemp(path.join(tmpdir(), 'netconf-mac-'));
const mount = path.join(workspace, 'mount');
let mounted = false;
try {
  await mkdir(mount);
  run('hdiutil', ['attach', '-readonly', '-nobrowse', '-mountpoint', mount, artifact]);
  mounted = true;
  const bundle = path.join(mount, 'NETCONF Client.app');
  const backend = path.join(bundle, 'Contents/Resources/backend/netconf-backend');
  run('codesign', ['--verify', '--deep', '--strict', bundle]);
  const env = { HOME: process.env.HOME, PATH: '/usr/bin:/bin', TMPDIR: workspace };
  const selfTest = JSON.parse(execFileSync(backend, ['--self-test'], { env, encoding: 'utf8' }));
  assert.equal(selfTest.ok, true);

  const app = await electron.launch({
    executablePath: path.join(bundle, 'Contents/MacOS/NETCONF Client'),
    args: [`--user-data-dir=${path.join(workspace, 'profile')}`],
    cwd: workspace,
    env,
    timeout: 30000,
  });
  let backendPid;
  try {
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true);
    const page = await app.firstWindow();
    await page.getByText('Backend ready', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Connect', exact: true }).isEnabled(), true);
    assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
    const state = await page.evaluate(() => window.netconf.getConnectionState());
    assert.equal(state.result.state, 'disconnected');
    const processes = execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' });
    for (const line of processes.split('\n')) {
      const match = line.trim().match(/^(\d+)\s+(\d+)\s+.*\/netconf-backend$/);
      if (match && Number(match[2]) === app.process().pid) backendPid = Number(match[1]);
    }
    assert.ok(backendPid, 'Electron must own the bundled backend process');
  } finally {
    await app.close();
  }
  assert.throws(() => process.kill(backendPid, 0), { code: 'ESRCH' });
  console.log('DMG passed: bundled Python/libyang, UI readiness, IPC and clean shutdown.');
} finally {
  if (mounted) run('hdiutil', ['detach', mount]);
  await rm(workspace, { recursive: true, force: true });
}
