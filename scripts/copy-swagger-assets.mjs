import { mkdirSync, copyFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const source = require('swagger-ui-dist/absolute-path')();
const target = new URL('../public/api-docs/', import.meta.url);
mkdirSync(target, { recursive: true });
for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-standalone-preset.js', 'favicon-16x16.png', 'favicon-32x32.png']) {
  copyFileSync(join(source, file), new URL(file, target));
}