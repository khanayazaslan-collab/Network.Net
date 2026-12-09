import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
// 0012 artık drizzle/eski/ altında arşivde: şema tek kaynaktan (0014) kurulur.
const clubCategoryMigration = readFileSync(
  new URL('../drizzle/eski/0012_club_categories_and_access.sql', import.meta.url),
  'utf8',
);

describe('clean Expo JSX runtime dependency', () => {
  it('declares the transformed JSX import directly and pins the NativeWind-compatible version', () => {
    const manifest = require('../package.json');
    expect(manifest.dependencies['react-native-css-interop']).toBe('0.2.1');
    expect(require.resolve('react-native-css-interop/jsx-runtime')).toMatch(/jsx-runtime/);
  });

  it('runs startup migrations without downloading pnpm through Corepack at runtime', () => {
    expect(dockerfile).toContain('CMD ["sh", "-c", "npm run db:migrate && exec node dist/index.js"]');
  });

  it('adds club channel columns in separate TiDB-compatible migration statements', () => {
    const statements = clubCategoryMigration.split('--> statement-breakpoint');
    expect(statements[0]).toContain('ADD COLUMN `category`');
    expect(statements[0]).not.toContain('accessRole');
    expect(statements[1]).toContain('ADD COLUMN `accessRole`');
  });
});
