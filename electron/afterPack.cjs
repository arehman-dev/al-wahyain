const fs = require('node:fs');
const path = require('node:path');

/**
 * electron-builder afterPack hook for Linux:
 * Passes `--no-sandbox` ONLY when `ALWAHYAIN_NO_SANDBOX=1` or when unprivileged
 * user namespaces are restricted by kernel/AppArmor policy without a setuid chrome-sandbox.
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'linux') return;

  const appOutDir = context.appOutDir;
  const exeName = context.packager.executableName;
  const exePath = path.join(appOutDir, exeName);
  const binPath = path.join(appOutDir, `${exeName}.bin`);

  if (fs.existsSync(exePath) && !fs.existsSync(binPath)) {
    fs.renameSync(exePath, binPath);
    const wrapperScript = `#!/usr/bin/env bash
SCRIPT_PATH="$(readlink -f "\${BASH_SOURCE[0]}")"
DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
EXTRA_ARGS=()
if [ "\${ALWAHYAIN_NO_SANDBOX:-0}" = "1" ]; then
  EXTRA_ARGS+=(--no-sandbox)
elif [ -r /proc/sys/kernel/unprivileged_userns_clone ] && [ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null)" = "0" ]; then
  EXTRA_ARGS+=(--no-sandbox)
elif [ -r /proc/sys/user/max_user_namespaces ] && [ "$(cat /proc/sys/user/max_user_namespaces 2>/dev/null)" = "0" ]; then
  EXTRA_ARGS+=(--no-sandbox)
elif [ -r /proc/sys/kernel/apparmor_restrict_unprivileged_userns ] && [ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ]; then
  if [ ! -u "$DIR/chrome-sandbox" ]; then
    EXTRA_ARGS+=(--no-sandbox)
  fi
fi
exec "$DIR/${exeName}.bin" "\${EXTRA_ARGS[@]}" "$@"
`;
    fs.writeFileSync(exePath, wrapperScript, { mode: 0o755 });
  }
};
