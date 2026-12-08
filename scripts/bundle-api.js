const path = require('path');
const esbuild = require(require.resolve('esbuild', {
  paths: [process.cwd(), path.join(process.cwd(), 'apps/restaurant'), path.join(process.cwd(), 'apps/customer_web'), path.join(process.cwd(), 'apps/delivery')],
}));

esbuild.buildSync({
  entryPoints: [path.join(process.cwd(), 'apps/api/dist/main.js')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(process.cwd(), 'apps/api/dist/bundle.cjs'),
  banner: {
    js: "var importMetaUrl = require('url').pathToFileURL(__filename).href;",
  },
  define: {
    'import.meta.url': 'importMetaUrl',
  },
  external: [
    '@prisma/client',
    '.prisma/client',
    'bcrypt',
    'bcryptjs',
    'class-transformer',
    '@fastify/static',
    '@nestjs/platform-fastify',
    '@nestjs/microservices',
    '@nestjs/websockets/socket-module',
  ],
});

console.log('[bundle-api] Built apps/api/dist/bundle.cjs successfully');

esbuild.buildSync({
  entryPoints: [path.join(process.cwd(), 'apps/api/dist/vercel.js')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: path.join(process.cwd(), 'apps/api/dist/vercel-bundle.cjs'),
  banner: {
    js: "var importMetaUrl = require('url').pathToFileURL(__filename).href;",
  },
  define: {
    'import.meta.url': 'importMetaUrl',
  },
  external: [
    '@prisma/client',
    '.prisma/client',
    'bcrypt',
    'bcryptjs',
    'class-transformer',
    '@fastify/static',
    '@nestjs/platform-fastify',
    '@nestjs/microservices',
    '@nestjs/websockets/socket-module',
  ],
});

console.log('[bundle-api] Built apps/api/dist/vercel-bundle.cjs successfully');
