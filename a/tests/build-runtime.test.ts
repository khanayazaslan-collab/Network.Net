import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

describe('clean Expo JSX runtime dependency', () => {
  it('declares the transformed JSX import directly and pins the NativeWind-compatible version', () => {
    const manifest = require('../package.json');
    expect(manifest.dependencies['react-native-css-interop']).toBe('0.2.1');
    expect(require.resolve('react-native-css-interop/jsx-runtime')).toMatch(/jsx-runtime/);
  });
});
