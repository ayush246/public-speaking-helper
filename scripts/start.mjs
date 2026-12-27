// Builds the app if it is missing or older than its source (after a git pull, say), then runs it at http://localhost:5210
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const built = 'dist/greenroom/browser/index.html', age = (f) => statSync(f).mtimeMs;
const newer = (dir, t) => readdirSync(dir, { recursive: true, withFileTypes: true }).some((e) => e.isFile() && age(join(e.parentPath, e.name)) > t);
const stale = () => { const t = age(built); return ['package-lock.json', 'angular.json'].some((f) => age(f) > t) || newer('src', t) || newer('public', t); };
if (!existsSync(built) || stale()) execFileSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build'], { stdio: 'inherit' });
await import('../server/index.mjs');
const url = `http://localhost:${process.env.GREENROOM_PORT || 5210}`, [cmd, ...args] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : process.platform === 'darwin' ? ['open', url] : ['xdg-open', url];
if (!process.env.NO_OPEN) spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
