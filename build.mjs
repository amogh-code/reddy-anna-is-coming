import { createRequire } from 'module'; const r = createRequire(process.env.TOOLS || import.meta.url); const es = r('esbuild');
const o = { bundle: true, minify: process.argv.includes('--min'), target: 'es2022', format: 'iife', legalComments: 'none', charset: 'utf8' };
await es.build({ ...o, entryPoints: ['src/main.js'], outfile: 'public/app.js' }); await es.build({ ...o, entryPoints: ['src/worker.js'], outfile: 'public/worker.js' }); console.log('built');
