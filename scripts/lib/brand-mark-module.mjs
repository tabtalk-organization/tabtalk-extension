// packages/design/brand-mark.ts is generated from the brand master by this module; tests/brand-assets.test.mjs keeps it equal.
// Regenerate after changing the master: node scripts/generate-brand-mark.mjs
export function renderBrandMarkModule(master) {
const inner = master.replace(/^[\s\S]*?<svg[^>]*>\s*/, '').replace(/\s*<\/svg>\s*$/, '');
const tagged = inner
  .replace(/(<clipPath id="tt-sc[PL]\d1">[\s\S]*?<\/g>)/g, '<g data-eye="">$1</g>')
  .replace(/(<ellipse[^>]*fill="url\(#tt-pupil\)"\/><ellipse[^>]*opacity="\.92"\/>)/g, '<g data-look="">$1</g>')
  .replace(/\n\s*/g, '').replace(/<!--[^>]*-->/g, '');
const defs = tagged.match(/<defs>[\s\S]*?<\/defs>/)[0];
const sky = tagged.match(/<defs><linearGradient id="tt-sky"[\s\S]*?<\/defs>/)[0];
// The parts are slices of the master string, so the module carries the drawing once.
const slice = part => { const at = tagged.indexOf(part); if (at < 0 || tagged.indexOf(part, at + 1) >= 0) throw Error('ambiguous part'); return `MASTER.slice(${at}, ${at + part.length})`; };
const purple = tagged.match(/<path d="[^"]+" fill="url\(#tt-purple\)"\/><g clip-path="url\(#tt-pclip\)">[\s\S]*?<\/g><\/g><\/g>(?=<path d="M351)/)[0];
const P = master.match(/<clipPath id="tt-pclip"><path d="([^"]+)"/)[1];
const pupils = [...master.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)" fill="url\(#tt-pupil\)"\/>/g)].map(m => m.slice(1).map(Number)).slice(2);
const r = n => +n.toFixed(1);
const offPupils = pupils.map(([x, y, rx, ry]) => [r(x - rx * .35), y, r(rx * 1.25), r(ry * 1.2)]);
const out = `/**
 * The brand mark as markup, for the places that draw it inline so its eyes can move: the chart entry, the chat's drawing hint,
 * the waiting mark, the website film and the share cards. Generated from assets/brand/tabtalk.svg (the master) and kept equal to
 * it by tests/brand-assets.test.mjs (regenerate: node scripts/generate-brand-mark.mjs); every size is this one drawing scaled.
 *
 * Every function takes a \`key\` that prefixes the drawing's ids, unique per copy in one document. Eyes are \`[data-eye]\` (blink:
 * scaleY about the eye's centre) and pupils \`[data-look]\` (look: translate by LOOK); the solo mark's pen is \`[data-pen]\`.
 */

const MASTER = ${JSON.stringify(tagged)};
const SKY = ${slice(sky)};
const DEFS = ${slice(defs)};
const PURPLE = ${slice(purple)};
const PURPLE_PATH = ${JSON.stringify(P)};
/** The purple friend's pupils as solid dots, for the one-colour mark. */
const OFF_PUPILS = ${JSON.stringify(offPupils)};
/** The solo mark fills the tile with the purple friend: the master's own shapes, scaled about its face. */
const SOLO = 'translate(31 -262) scale(1.5)';
/** The pen's upward trend line, across the solo friend's body under its eyes, in the 512 box. */
const PEN = 'M149.3 485.6L208.8 436.3L249.6 456.7L322.7 390.4';
const PEN_ENDS = [[149.3, 485.6], [322.7, 390.4]] as const;
/** Where the pupils turn while the pen draws, in the friend's own units: down and left, at the line. */
export const LOOK = { x: -8, y: 14 } as const;
export const BRAND_VIEWBOX = '0 0 512 512';

const ids = (markup: string, key: string) => markup.replace(/tt-/g, \`\${key}-\`);
const paint = (color: string) => \`style="fill:\${color}"\`;

/** The full master: tile, sky, both friends and the motion ticks. \`tile: false\` drops the tile and sky, leaving the friends. */
export function brandMark(key: string, { tile = true }: { tile?: boolean } = {}) {
  const body = tile ? MASTER : MASTER.replace(/<defs><linearGradient id="tt-sky"[\\s\\S]*?<rect width="512" height="512" fill="url\\(#tt-sky\\)" filter="url\\(#tt-grain\\)"\\/>/, '').replace(' clip-path="url(#tt-tile)"', '');
  return ids(body, key);
}

/** The pen, hidden until it draws (opacity 0, dash fully offset); \`drawn\` shows it finished. */
const pen = (color: string, drawn: boolean) => \`<g data-pen=""\${drawn ? '' : ' opacity="0"'}><path d="\${PEN}" pathLength="100" fill="none" style="stroke:\${color}" stroke-width="18.7" stroke-linecap="round" stroke-linejoin="round"\${drawn ? '' : ' stroke-dasharray="100" stroke-dashoffset="100"'}/>\`
  + PEN_ENDS.map(([x, y]) => \`<circle cx="\${x}" cy="\${y}" r="15" \${paint(color)}\${drawn ? '' : ' opacity="0"'}/>\`).join('') + '</g>';
const looking = (markup: string) => markup.replace(/<g data-look="">/g, \`<g data-look="" transform="translate(\${LOOK.x} \${LOOK.y})">\`);

/** The purple friend alone on the sky tile, in colour. \`drawn\`: the pen's line finished and the eyes on it. */
export function soloMark(key: string, { drawn = false }: { drawn?: boolean } = {}) {
  const friend = drawn ? looking(PURPLE) : PURPLE;
  return ids(\`\${DEFS}<g clip-path="url(#tt-tile)">\${SKY}<rect width="512" height="512" fill="url(#tt-sky)" filter="url(#tt-grain)"/><g transform="\${SOLO}">\${friend}</g>\${pen('#FFFFFF', drawn)}</g>\`, key);
}

/** The solo mark in one colour for a toolbar: a \`tile\` square with the friend cut to \`hole\`, pupils and pen in the tile colour. Colours may be CSS values (var(), currentColor). */
export function soloMarkFlat(key: string, { tile, hole }: { tile: string; hole: string }) {
  const eyes = OFF_PUPILS.map(([x, y, rx, ry]) => \`<g data-eye=""><g data-look=""><ellipse cx="\${x}" cy="\${y}" rx="\${rx}" ry="\${ry}" \${paint(tile)}/></g></g>\`).join('');
  return \`<clipPath id="\${key}-tile"><rect width="512" height="512" rx="104"/></clipPath><g clip-path="url(#\${key}-tile)"><rect width="512" height="512" \${paint(tile)}/>\`
    + \`<g transform="\${SOLO}"><path d="\${PURPLE_PATH}" \${paint(hole)}/>\${eyes}</g>\${pen(tile, false)}</g>\`;
}

/** A complete standalone SVG document of a mark body, for an <img> or a data URI. */
export const brandSvg = (body: string, size = 512) => \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="\${BRAND_VIEWBOX}" width="\${size}" height="\${size}">\${body}</svg>\`;
/** The friends without the tile overhang the 512 box; this view frames them, crests to base. */
export const FRIENDS_VIEWBOX = '-6 150 524 362';
`;
return out;
}
