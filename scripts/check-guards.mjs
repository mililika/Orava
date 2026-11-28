// Guards that keep the old key leak and direct database access from coming back (todo/07-ci.md).
// Run after `npm run build -w @orava/web` (the web build must exist in apps/web/dist). CI runs it
// on a build without the real env; the Vercel build runs it too (`npm run build:checked` in
// apps/web), where the production EXPO_PUBLIC_ values are bundled.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Paths are relative to the repo root, wherever this is run from.
process.chdir(join(dirname(fileURLToPath(import.meta.url)), '..'));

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
/** Every JWT-shaped string in `text` whose payload says `"role": "service_role"`. */
const serviceRoleJwts = (text) =>
  [...text.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g)].filter(([, payload]) => {
    try {
      return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role';
    } catch {
      return false;
    }
  });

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
    // A Google API key (the Gemini key that leaked in the hackathon build).
    /AIza[0-9A-Za-z_-]{35}/,
  ];
  for (const file of walk(dist).filter((f) => /\.(js|html|json|map)$/.test(f))) {
    const text = readFileSync(file, 'utf8');
    for (const needle of needles) {
      const found = typeof needle === 'string' ? text.includes(needle) : needle.test(text);
      if (found) failures.push(`${file} contains "${needle}"`);
    }
    // A legacy Supabase service_role key is a JWT: "service_role" is only in its base64 payload.
    if (serviceRoleJwts(text).length) failures.push(`${file} contains a service_role JWT`);
  }
}

if (failures.length > 0) {
  console.error('Guard check failed:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('Guard checks passed.');
