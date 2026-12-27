// Starts Ollama if it is installed but not running. One we started stops with the app; one that was running already is left alone.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { OLLAMA } from './models.mjs';
const up = () => fetch(OLLAMA + '/api/version', { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false);
const own = join(process.env.LOCALAPPDATA || '', 'Programs', 'Ollama', 'ollama.exe');
export const COMMAND = process.platform === 'win32' && existsSync(own) ? own : 'ollama';
export async function wakeOllama() {
  if (await up()) return true; if (process.env.OLLAMA_HOST_URL) return false; // somewhere else: not ours to start
  let failed = false; const child = spawn(COMMAND, ['serve'], { stdio: 'ignore', windowsHide: true }); child.on('error', () => { failed = true; }); child.on('exit', () => { failed = true; });
  process.on('exit', () => child.kill()); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit());
  for (let i = 0; i < 40 && !failed; i++) { if (await up()) return true; await new Promise((r) => setTimeout(r, 250)); }
  return false;
}
