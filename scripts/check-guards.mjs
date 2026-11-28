// Guards that keep the old key leak and direct database access from coming back (todo/07-ci.md).
// Run after `npm run build -w @orava/web` (the web build must exist in apps/web/dist).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const failures = [];

// 1. apps/web must not depend on a database or AI client.
const webPackage = JSON.parse(readFileSync('apps/web/package.json', 'utf8'));
const forbidden = [
  'pg',
  'postgres',
  'drizzle-orm',
  'drizzle-kit',
  '@google/genai',
  '@google/generative-ai',
];
const deps = { ...webPackage.dependencies, ...webPackage.devDependencies };
for (const name of forbidden) {
  if (name in deps)
    failures.push(`apps/web depends on "${name}" (the browser must only talk to /api)`);
}

// 2. supabase-js is only for sign-in, so only src/lib/auth.ts may import it.
const allowed = join('apps', 'web', 'src', 'lib', 'auth.ts');
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules' || name === 'dist') return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
for (const file of walk(join('apps', 'web')).filter((f) => /\.(ts|tsx|js|jsx)$/.test(f))) {
  if (file !== allowed && readFileSync(file, 'utf8').includes('@supabase/supabase-js')) {
    failures.push(`${file} imports @supabase/supabase-js (only ${allowed} may)`);
  }
}

// 3. The exported web bundle must not contain server secrets or endpoints.
const dist = join('apps', 'web', 'dist');
if (!existsSync(dist)) {
  failures.push('apps/web/dist is missing: build the web app first');
} else {
  // supabase-js itself mentions the "sb_secret_" prefix, so match a key-shaped value, not the prefix.
  const needles = [
    'generativelanguage',
    'x-goog-api-key',
    'postgres://',
    'postgresql://',
    'DATABASE_URL',
    'service_role',
    /sb_secret_[A-Za-z0-9_-]{16,}/,
  ];
  for (const file of walk(dist).filter((f) => /\.(js|html|json|map)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    for (const needle of needles) {
      const found = typeof needle === 'string' ? text.includes(needle) : needle.test(text);
      if (found) failures.push(`${file} contains "${needle}"`);
    }
  }
}

if (failures.length > 0) {
  console.error('Guard check failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('Guard checks passed.');
