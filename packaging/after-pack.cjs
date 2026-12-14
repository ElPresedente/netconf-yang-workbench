const { rename, writeFile, chmod } = require('node:fs/promises');
const path = require('node:path');

module.exports = async ({ appOutDir, electronPlatformName }) => {
  if (electronPlatformName !== 'linux') return;
  const executable = path.join(appOutDir, 'netconf-client');
  await rename(executable, `${executable}.bin`);
  await writeFile(executable, `#!/bin/sh
APP_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
# Prefer system schemas when available, with bundled GTK schemas as a fallback.
export XDG_DATA_DIRS="\${XDG_DATA_DIRS:-/usr/local/share:/usr/share}:$APP_DIR/resources/linux-libs"
# Forwarded X11 displays in WSL often lack a usable OpenGL context.
if [ -n "$WSL_DISTRO_NAME" ] && [ -n "$DISPLAY" ]; then
  case "$DISPLAY" in
    :0|:0.0) ;;
    *) set -- --disable-gpu "$@" ;;
  esac
fi
export LD_LIBRARY_PATH="$APP_DIR/resources/linux-libs:$APP_DIR\${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$APP_DIR/netconf-client.bin" "$@"
`);
  await chmod(executable, 0o755);
};
