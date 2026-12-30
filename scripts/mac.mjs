import { execFileSync } from 'node:child_process';
import path from 'node:path';

if (process.platform !== 'darwin') {
  throw new Error('macOS packaging requires a Mac.');
}

const python = process.env.NETCONF_PYTHON || path.resolve('backend/.venv/bin/python');
const pythonArch = execFileSync(python, ['-c', 'import platform; print(platform.machine())'], { encoding: 'utf8' }).trim();
const macArch = process.arch === 'x64' ? 'x86_64' : process.arch;
if (pythonArch !== macArch) {
  throw new Error(`Node.js and Python must target the same architecture (${macArch} expected, ${pythonArch} found).`);
}

const run = (executable, args) => execFileSync(executable, args, { stdio: 'inherit' });
const backend = 'dist/packaging/mac-backend';
run('npm', ['run', 'build']);
run(python, ['-m', 'PyInstaller', '--noconfirm', '--distpath', backend,
  '--workpath', 'dist/packaging/pyinstaller-mac', 'packaging/backend.spec']);
const frozen = path.join(backend, 'netconf-backend', 'netconf-backend');
const env = { ...process.env };
delete env.NETCONF_LIBYANG_MODULES;
execFileSync(frozen, ['--self-test'], { stdio: 'inherit', env });
run(process.execPath, ['node_modules/electron-builder/cli.js', '--mac', `--${process.arch}`, '--publish', 'never']);
