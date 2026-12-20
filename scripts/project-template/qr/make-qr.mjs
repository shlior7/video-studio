// QR for the film with the black drumstick in the centre. Error correction H (30%) so the cleared centre still scans.
//   node out/qr/make-qr.mjs <url>
import QRCode from 'qrcode';
import { writeFileSync } from 'node:fs';
const url = process.argv[2];
const qr = QRCode.create(url, { errorCorrectionLevel: 'H' });
const n = qr.modules.size, data = qr.modules.data;
writeFileSync(new URL('./matrix.json', import.meta.url), JSON.stringify({ n, version: qr.version, rows: Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => data[y * n + x])) }));
console.log(`version ${qr.version}, ${n}x${n} modules, EC=H`);
