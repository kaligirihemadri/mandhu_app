import { mkdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const svg = await readFile('public/icons/icon.svg');
await mkdir('public/icons', { recursive: true });

await sharp(svg).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(svg).resize(512, 512).png().toFile('public/icons/icon-512.png');
await sharp(svg).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');

// Maskable icon: full-bleed background with the bottle scaled into the safe zone.
const maskable = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3D1B5E"/><stop offset="55%" stop-color="#5B2A86"/><stop offset="100%" stop-color="#8B4FD1"/>
    </linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FFD9C8"/><stop offset="100%" stop-color="#FF6B3D"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256 256) scale(0.74) translate(-256 -256)">
    <rect x="224" y="92" width="64" height="42" rx="12" fill="#FFD9C8"/>
    <path d="M230 132 h52 v58 c0 26 42 40 42 86 v112 a34 34 0 0 1 -34 34 h-68 a34 34 0 0 1 -34 -34 v-112 c0 -46 42 -60 42 -86 z" fill="url(#glass)"/>
    <rect x="206" y="286" width="100" height="88" rx="18" fill="#ffffff" fill-opacity="0.94"/>
    <path d="M258 312 c-22 8 -34 25 -34 45 h68 c0 -20 -12 -37 -34 -45 z" fill="#5B2A86"/>
  </g>
</svg>`);
await sharp(maskable).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');

console.log('icons written');
