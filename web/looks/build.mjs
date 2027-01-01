/* node looks/build.mjs: bundles the three design directions into public/looks */
import { build } from 'esbuild';
await build({ entryPoints: { 1: 'looks/one.js', 2: 'looks/two.js', 3: 'looks/three.js' }, bundle: true, minify: true, format: 'iife', target: 'es2022', outdir: '../public/looks' });
