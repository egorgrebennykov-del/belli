import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const api = spawn(process.execPath, [path.join(__dirname, 'wavie-api-server.mjs')], {
  cwd: ROOT,
  stdio: 'inherit',
});

const expo = spawn(
  process.execPath,
  ['--use-system-ca', './node_modules/expo/bin/cli', 'start', '--web', '--clear'],
  {
    cwd: ROOT,
    stdio: 'inherit',
  }
);

function shutdown() {
  api.kill();
  expo.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
expo.on('exit', (code) => {
  api.kill();
  process.exit(code ?? 0);
});
