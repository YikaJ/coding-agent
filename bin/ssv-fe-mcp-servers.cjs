#!/usr/bin/env node
// 简单启动器，使用 npx tsx 运行 src/index.ts
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const entry = path.resolve(__dirname, '../src/index.ts');

// 检查入口文件是否存在
if (!fs.existsSync(entry)) {
  console.error('错误: 找不到入口文件 src/index.ts');
  process.exit(1);
}

// 直接使用 npx tsx
const child = spawn('npx', ['tsx', entry, ...process.argv.slice(2)], {
  stdio: 'inherit',
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error('启动失败:', err.message);
  process.exit(1);
});

