import sharp from 'sharp';

export const brandIconSizes = [16, 24, 32, 48, 128];

/** The master is a 512-unit full-bleed rounded tile; its night-sky colour flattens the opaque exports. */
const UNITS = 512;
const TILE = `<rect width="${UNITS}" height="${UNITS}" rx="104"/>`;
const SKY = '#241F52';
const density = size => Math.max(72, 72 * size / UNITS * 2);

/** The store's 128px canvas holds the tile at 96px with 16px transparent margins; toolbar icons use the master as drawn. */
export async function renderBrandPng(source, size) {
  const svg = size === 128
    ? source.replace(/(<svg\b[^>]*>)/, `$1<g transform="translate(${UNITS / 8} ${UNITS / 8}) scale(.75)">`).replace('</svg>', '</g></svg>')
    : source;
  return sharp(Buffer.from(svg), { density: density(size) })
    .resize(size, size, { kernel: 'lanczos3' })
    .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false })
    .toBuffer();
}

export const tokenImageSize = 1024;

const SKY_RECT = '<rect width="512" height="512" fill="url(#tt-sky)" filter="url(#tt-grain)"/>';

/** The master without its rounded corners, friends scaled to 80% about (256, 220) so all four eyes sit inside a circle crop:
 * token lists, iOS home screens and avatars round it themselves. */
export function fullBleed(source) {
  if (!source.includes(TILE) || !source.includes(SKY_RECT)) throw new Error('Brand master lacks the expected tile or sky');
  return source.replaceAll(TILE, `<rect width="${UNITS}" height="${UNITS}"/>`)
    .replace(SKY_RECT, `${SKY_RECT}<g transform="translate(51.2 44) scale(.8)">`)
    .replace(/<\/g>\s*<\/svg>\s*$/, '</g></g></svg>\n');
}
const opaque = (svg, size) => sharp(Buffer.from(svg), { density: density(size) })
  .resize(size, size, { kernel: 'lanczos3' })
  .flatten({ background: SKY })
  .png({ compressionLevel: 9, adaptiveFiltering: true, palette: false })
  .toBuffer();

/** Token lists crop to a circle or a square, so the mark sits full-bleed and opaque; both friends' eyes stay inside either crop. */
export const renderTokenPng = source => opaque(fullBleed(source), tokenImageSize);

/** iOS rounds the home-screen icon and paints transparency black, so the apple-touch icon is the full-bleed tile at 180px. */
export const appleIconSize = 180;
export const renderAppleIcon = source => opaque(fullBleed(source), appleIconSize);

/** /favicon.ico for clients that skip the SVG icon: the 16, 32 and 48px Chrome icons as PNG entries of one ICO. */
export async function renderFaviconIco(source) {
  const images = await Promise.all([16, 32, 48].map(size => renderBrandPng(source, size)));
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach((png, i) => {
    const size = [16, 32, 48][i], entry = 6 + 16 * i;
    header.writeUInt8(size, entry); header.writeUInt8(size, entry + 1); header.writeUInt8(0, entry + 2); header.writeUInt8(0, entry + 3);
    header.writeUInt16LE(1, entry + 4); header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8); header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images]);
}
