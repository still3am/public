import QRCode from 'qrcode';
const cache = new Map();
export function localQrUrl(value, size = 360) {
  const text = String(value || '');
  if (!text || text.length > 2000) throw Error('This link is too long for a QR code.');
  const width = Math.max(128, Math.min(1200, Number(size) || 360));
  const key = width + ':' + text;
  if (cache.has(key)) return cache.get(key);
  const code = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const cells = code.modules, n = cells.size, margin = 4;
  const path = [];
  for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) if (cells.get(row, col)) path.push(`M${col+margin},${row+margin}h1v1h-1z`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 0 ${n+margin*2} ${n+margin*2}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n+margin*2}v${n+margin*2}H0z"/><path fill="#000" d="${path.join('')}"/></svg>`;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  if (cache.size >= 16) cache.delete(cache.keys().next().value);
  cache.set(key, url);
  return url;
}
if (typeof window !== 'undefined') window.addEventListener('account:cleared', () => cache.clear());
