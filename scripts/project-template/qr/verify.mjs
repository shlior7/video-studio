// decodes the QR from the PNG (also at small sizes) to prove it scans
import jsQR from 'jsqr'; import { PNG } from 'pngjs'; import { readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const ff = new URL('../node_modules/ffmpeg-static/ffmpeg', import.meta.url).pathname;
for (const px of [1320, 600, 300, 180]) {
  const tmp = `/tmp/pk-qr-${px}.png`;
  execFileSync(ff, ['-v', 'error', '-y', '-i', new URL('./qr.png', import.meta.url).pathname, '-vf', `scale=${px}:${px}:flags=area`, tmp]);
  const png = PNG.sync.read(readFileSync(tmp));
  const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  console.log(`${px}px: ${r ? 'scans → ' + r.data : 'FAILED'}`);
}
