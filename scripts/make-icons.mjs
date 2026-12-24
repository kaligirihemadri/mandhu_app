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

function shopSvg(maskable) {
  const safe = maskable ? 'translate(256 256) scale(0.74) translate(-256 -256)' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0B4F4A"/><stop offset="55%" stop-color="#0F766E"/><stop offset="100%" stop-color="#20B2A6"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#bg)"/>
    <g transform="${safe}">
      <path d="M120 214 h272 l24 62 a34 34 0 0 1 -31 19 h-11 a34 34 0 0 1 -33 -26 l-4 -16 -4 16 a34 34 0 0 1 -33 26 h-12 a34 34 0 0 1 -33 -26 l-4 -16 -4 16 a34 34 0 0 1 -33 26 h-12 a34 34 0 0 1 -33 -26 l-4 -16 -4 16 a34 34 0 0 1 -33 26 h-11 a34 34 0 0 1 -31 -19 z" fill="#ffffff"/>
      <rect x="146" y="295" width="220" height="126" rx="16" fill="#ffffff" fill-opacity="0.94"/>
      <rect x="176" y="330" width="74" height="91" rx="12" fill="#0F766E"/>
      <rect x="268" y="330" width="72" height="48" rx="12" fill="#FCD34D"/>
      <rect x="298" y="242" width="36" height="22" rx="6" fill="#0B4F4A"/>
      <path d="M300 262 h32 v34 c0 15 24 23 24 50 v64 a22 22 0 0 1 -22 22 h-36 a22 22 0 0 1 -22 -22 v-64 c0 -27 24 -35 24 -50 z" fill="#0B4F4A" opacity="0.91"/>
      <rect x="290" y="366" width="52" height="44" rx="10" fill="#ffffff"/>
    </g>
  </svg>`;
}

function riderSvg(maskable) {
  const safe = maskable ? 'translate(256 256) scale(0.74) translate(-256 -256)' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#172554"/><stop offset="55%" stop-color="#1D4ED8"/><stop offset="100%" stop-color="#60A5FA"/>
      </linearGradient>
    </defs>
    <rect width="512" height="512" fill="url(#bg)"/>
    <g transform="${safe}">
      <circle cx="166" cy="344" r="58" fill="none" stroke="#ffffff" stroke-width="22"/>
      <circle cx="362" cy="344" r="58" fill="none" stroke="#ffffff" stroke-width="22"/>
      <path d="M166 344 L218 262 h76 l44 82 M294 262 l44 -62 h36" fill="none" stroke="#ffffff" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="242" y="196" width="84" height="64" rx="12" fill="#FFB18F"/>
      <path d="M262 196 v-24 h38 v24" fill="none" stroke="#FFB18F" stroke-width="14" stroke-linecap="round"/>
      <circle cx="382" cy="180" r="24" fill="#FCD34D"/>
      <path d="M132 426 h268" stroke="#ffffff" stroke-opacity="0.35" stroke-width="14" stroke-linecap="round"/>
    </g>
  </svg>`;
}

const shop = Buffer.from(shopSvg(false));
const shopMaskable = Buffer.from(shopSvg(true));
await sharp(shop).resize(192, 192).png().toFile('public/icons/shop-192.png');
await sharp(shop).resize(512, 512).png().toFile('public/icons/shop-512.png');
await sharp(shop).resize(180, 180).png().toFile('public/icons/shop-180.png');
await sharp(shopMaskable).resize(512, 512).png().toFile('public/icons/shop-maskable-512.png');

const rider = Buffer.from(riderSvg(false));
const riderMaskable = Buffer.from(riderSvg(true));
await sharp(rider).resize(192, 192).png().toFile('public/icons/rider-192.png');
await sharp(rider).resize(512, 512).png().toFile('public/icons/rider-512.png');
await sharp(rider).resize(180, 180).png().toFile('public/icons/rider-180.png');
await sharp(riderMaskable).resize(512, 512).png().toFile('public/icons/rider-maskable-512.png');

console.log('icons written');
