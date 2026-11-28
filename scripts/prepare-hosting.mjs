import {copyFile, mkdir, readdir} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('firebase-public/', root);
const publicAssets = [
  'index.html',
  'mathbina-layout.css',
  'mathbina-avatars.js',
  'mathbina-battle.mjs',
  'mathbina-intro.mp4',
  'mathbina-intro.webp',
  'mathbina-kampung-mula.jpg',
  'mathbina-pembukaan.webp',
  'kampung.mjs',
  'kampung-model.mjs',
  'math-topics.js',
  'firebase-config.js',
  'gallery.json',
  'manifest.webmanifest',
  'mathbina-icon-192.png',
  'mathbina-icon-512.png',
  'mathbina-icon-1024.png',
  'mathbina-apple-touch-icon.png',
  'sw.js'
];

await mkdir(output, {recursive: true});
const contents = await readdir(output, {withFileTypes: true});
const unexpected = contents.filter(entry => !entry.isFile() || !publicAssets.includes(entry.name));
if (unexpected.length) {
  throw new Error('Folder Firebase Hosting mengandungi fail di luar senarai aset awam.');
}
await Promise.all(publicAssets.map(path => copyFile(new URL(path, root), new URL(path, output))));
console.log('Aset awam MathBina sedia untuk Firebase Hosting.');
