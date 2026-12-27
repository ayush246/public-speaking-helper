// The local server and Angular's development server, together. Ctrl+C stops both.
import { spawn } from 'node:child_process';
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' });
const kids = [run(['server/index.mjs']), run(['node_modules/@angular/cli/bin/ng.js', 'serve', '--open'])];
const stop = () => { for (const k of kids) k.kill(); process.exit(); };
for (const k of kids) k.on('exit', stop); process.on('SIGINT', stop); process.on('SIGTERM', stop);
