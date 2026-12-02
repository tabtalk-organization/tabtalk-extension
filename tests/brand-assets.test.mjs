import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { brandIconSizes, renderBrandPng } from '../scripts/lib/brand-assets.mjs';

const source = await readFile(new URL('../packages/design/assets/brand/tabtalk.svg', import.meta.url), 'utf8');

// Sample points in the master's 512-unit box: night sky, the purple and lime friends, their eyes.
const SKY_AT = [256, 60], PURPLE_AT = [80, 460], LIME_AT = [420, 470], SCLERA_AT = [214, 420], PUPIL_AT = [240, 391];
const isSky = ([r, g, b]) => b > r && b > g && r < 80 && g < 70;
const isPurple = ([r, g, b]) => b > 200 && r > 90 && g < 120;
const isLime = ([r, g, b]) => g > 180 && r > 140 && b < 120;

test('Chrome icons are small lossless RGBA images: night tile, purple and lime friends, transparent corners', async () => {
  for (const size of brandIconSizes) {
    const bytes = await renderBrandPng(source, size);
    const metadata = await sharp(bytes).metadata();
    assert.equal(metadata.format, 'png');
    assert.equal(metadata.width, size);
    assert.equal(metadata.height, size);
    assert.equal(metadata.hasAlpha, true);
    assert.ok(bytes.length < (size === 128 ? 24_000 : 8_000), `${size}px is ${bytes.length} bytes`);
    const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
    assert.ok(pixel(0, 0)[3] <= 4 && pixel(size - 1, size - 1)[3] <= 4, `${size}px corners stay transparent`);
    const scale = size === 128 ? 96 / 512 : size / 512;
    const offset = size === 128 ? 16 : 0;
    const at = ([x, y]) => pixel(Math.floor(offset + x * scale), Math.floor(offset + y * scale));
    assert.ok(isSky(at(SKY_AT)), `${size}px night sky`);
    assert.ok(isPurple(at(PURPLE_AT)), `${size}px purple friend`);
    assert.ok(isLime(at(LIME_AT)), `${size}px lime friend`);
    if (size >= 32) {
      const sclera = at(SCLERA_AT), pupil = at(PUPIL_AT);
      assert.ok(sclera[0] > 200 && sclera[1] > 200 && pupil[0] < 90, `${size}px eyes stay readable`);
    }
  }
});

test('store icon has exactly 16 transparent pixels around its 96px tile', async () => {
  const { data } = await sharp(await renderBrandPng(source, 128)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bounds = [128, 128, -1, -1];
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    if (!data[(y * 128 + x) * 4 + 3]) continue;
    bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y);
    bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
  }
  assert.deepEqual(bounds, [16, 16, 111, 111]);
});

test('token image is an opaque 1024px full-bleed mark that survives a circle crop', async () => {
  const { renderTokenPng, tokenImageSize } = await import('../scripts/lib/brand-assets.mjs');
  const bytes = await renderTokenPng(source);
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, tokenImageSize);
  assert.equal(info.height, tokenImageSize);
  const pixel = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  for (const [x, y] of [[0, 0], [1023, 0], [512, 2], [2, 200]]) {
    const p = pixel(x, y);
    assert.ok(p[3] === 255 && isSky(p), `opaque night sky at ${x},${y}`);
  }
  // fullBleed scales the friends to 80% about (256, 220).
  const place = ([x, y]) => [256 + (x - 256) * .8, 220 + (y - 220) * .8];
  const unit = tokenImageSize / 512, px = p => pixel(...place(p).map(v => Math.round(v * unit)));
  assert.ok(isPurple(px([60, 500])), 'purple friend in place');
  assert.ok(px(PUPIL_AT)[0] < 60, 'eyes in place');
  for (const [x, y, r] of [[127, 393, 56], [220, 393, 57], [351, 403, 53], [435, 406, 50]]) {
    const [cx, cy] = place([x, y]);
    assert.ok(Math.hypot(cx - 256, cy - 256) + r * .8 < 250, `eye at ${x},${y} inside the circle crop`);
  }
});

test('website favicon.ico holds the 16/32/48px icons and the iPhone icon is an opaque 180px full-bleed tile', async () => {
  const { renderAppleIcon, renderFaviconIco } = await import('../scripts/lib/brand-assets.mjs');
  const ico = await renderFaviconIco(source);
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3]);
  for (const [i, size] of [16, 32, 48].entries()) {
    const entry = 6 + 16 * i, length = ico.readUInt32LE(entry + 8), offset = ico.readUInt32LE(entry + 12);
    assert.equal(ico.readUInt8(entry), size);
    assert.deepEqual(ico.subarray(offset, offset + length), await renderBrandPng(source, size));
  }
  const { data, info } = await sharp(await renderAppleIcon(source)).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [180, 180, 3]);
  assert.ok(isSky([...data.subarray(0, 3)]), 'night-sky corner, nothing for iOS to paint black');
});

test('the inline brand mark module is generated from the master', async () => {
  const { renderBrandMarkModule } = await import('../scripts/lib/brand-mark-module.mjs');
  const committed = await readFile(new URL('../packages/design/brand-mark.ts', import.meta.url), 'utf8');
  assert.equal(committed, renderBrandMarkModule(source), 'run node scripts/generate-brand-mark.mjs');
});

test('inline marks render the master: full mark, solo friend, one-colour toolbar mark', async () => {
  const { brandMark, brandSvg, soloMark, soloMarkFlat } = await import('../packages/design/brand-mark.ts');
  const raster = async body => {
    const { data, info } = await sharp(Buffer.from(brandSvg(body))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return ([x, y]) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  };
  const full = await raster(brandMark('a'));
  assert.ok(isSky(full(SKY_AT)) && isPurple(full(PURPLE_AT)) && isLime(full(LIME_AT)), 'full mark matches the master');
  const solo = await raster(soloMark('b'));
  assert.ok(isSky(solo([256, 30])) && isPurple(solo([150, 480])) && !isLime(solo([440, 470])), 'solo mark: sky and the purple friend only');
  const flat = await raster(soloMarkFlat('c', { tile: '#000000', hole: '#FFFFFF' }));
  assert.deepEqual(flat([256, 30]).slice(0, 3), [0, 0, 0]);
  assert.deepEqual(flat([256, 200]).slice(0, 3), [255, 255, 255]);
  for (const markup of [brandMark('k'), soloMark('k'), soloMarkFlat('k', { tile: 'red', hole: 'blue' })]) assert.ok(!/tt-/.test(markup) && /id="k-/.test(markup), 'ids carry the key');
});
