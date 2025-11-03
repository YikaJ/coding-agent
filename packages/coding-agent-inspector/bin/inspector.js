#!/usr/bin/env node

import('../dist/index.js').catch((error) => {
  console.error('Failed to start inspector:', error);
  process.exit(1);
});

