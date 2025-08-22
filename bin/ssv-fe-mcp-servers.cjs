#!/usr/bin/env node
// Thin launcher to run tsx against src/index.ts (CommonJS version)
const { spawn } = require('node:child_process');
const path = require('node:path');

const tsxBin = path.resolve(__dirname, '../node_modules/.bin/tsx');
const entry = path.resolve(__dirname, '../src/index.ts');

const child = spawn(tsxBin, [entry, ...process.argv.slice(2)], {
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

