import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');

describe('clean Expo JSX runtime dependency', () => {
  it('declares the transformed JSX import directly and pins the NativeWind-compatible version', () => {
    const manifest = require('../package.json');
    expect(manifest.dependencies['react-native-css-interop']).toBe('0.2.1');
    expect(require.resolve('react-native-css-interop/jsx-runtime')).toMatch(/jsx-runtime/);
  });

  it('runs startup migrations without downloading pnpm through Corepack at runtime', () => {
    expect(dockerfile).toContain('CMD ["sh", "-c", "npm run db:migrate && exec node dist/index.js"]');
  });
});
