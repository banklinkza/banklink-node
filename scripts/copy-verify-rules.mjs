import { copyFileSync } from 'node:fs';

// The portable evaluator and its declarations are built alongside the Python runtime.
for (const extension of ['js', 'd.ts']) {
  copyFileSync('src/verifyRules.' + extension, 'dist/verifyRules.' + extension);
}
