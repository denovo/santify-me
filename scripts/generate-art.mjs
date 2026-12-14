/**
 * Generates the original SVG brand kit for Santify Me!
 * All artwork is drawn here from scratch — no tracing, no stock assets.
 * Run: node scripts/generate-art.mjs
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const artDir = join(root, 'public', 'art');
const iconDir = join(root, 'public', 'icons');
mkdirSync(artDir, { recursive: true });
mkdirSync(iconDir, { recursive: true });

const C = {
  red: '#C62828', redDark: '#9E1F1F', pine: '#164A35', cream: '#FFF5E4',
  creamDeep: '#F3E3C8', gold: '#E8B44F', ink: '#252525', snow: '#FFFFFF',
  shade: '#E8DCC8',
};

const svg = (w, h, body, title = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"${title ? ` aria-label="${title}"` : ' aria-hidden="true"'}>
${body}
</svg>\n`;

const stroke = (d, width = 5, colour = C.ink, extra = '') =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra ? ` ${extra}` : ''}/>`;
const fill = (d, colour, width = 5, extra = '') =>
  `<path d="${d}" fill="${colour}" stroke="${C.ink}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra ? ` ${extra}` : ''}/>`;
const circle = (cx, cy, r, colour, width = 4) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colour}" stroke="${C.ink}" stroke-width="${width}"/>`;
const el = (cx, cy, rx, ry, colour, width = 4) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${colour}" stroke="${C.ink}" stroke-width="${width}"/>`;

const star = (x, y, r, colour = C.gold) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${(x + Math.cos(a) * rad).toFixed(1)},${(y + Math.sin(a) * rad).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${colour}" stroke="${C.ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
};

/* ------------------------------------------------------------------ */
/* Shared character parts — every pose uses these exact shapes         */
/* ------------------------------------------------------------------ */

// Shared drawing space for both fitted camera hats and the smaller mascot hat.
const crown = 'M44 212 C49 170 72 101 113 66 C143 40 182 23 211 29 C254 37 285 73 302 113 C311 135 317 149 332 162 C319 179 300 183 279 167 C256 152 240 127 229 106 C248 137 258 170 277 204 Z';
const fold = 'M187 64 C216 64 234 88 246 105 C268 139 284 161 312 169 C294 183 260 159 239 123 C228 103 219 84 187 64 Z';
const lowerFold = 'M52 194 C89 176 133 178 164 161 C144 180 119 187 97 196 C159 185 219 166 250 145 L277 204 L44 216 Z';
const cuff = 'M36 199 C42 188 56 189 64 190 C111 177 182 173 224 178 C245 173 265 178 275 181 C294 181 303 194 299 207 C308 220 302 237 288 240 C281 248 269 247 261 244 C206 237 140 239 84 250 C72 255 59 255 51 250 C35 253 25 242 27 231 C17 220 23 204 36 199 Z';
const cuffShade = 'M28 225 C39 239 53 238 64 233 C76 240 92 237 99 231 C138 231 169 223 203 227 C223 222 245 225 258 230 C276 234 290 230 299 219 C302 233 293 239 286 238 C280 246 267 245 261 241 C206 235 137 237 84 247 C69 253 57 252 51 247 C38 251 26 239 28 225 Z';
const pom = 'M307 154 C309 144 321 142 328 148 C337 144 346 152 346 160 C356 166 355 178 349 184 C350 195 339 202 331 198 C323 206 312 202 308 196 C297 198 290 188 294 179 C287 171 294 158 302 158 Z';
const pomShade = 'M295 177 C302 185 311 185 317 181 C322 192 335 191 340 183 C346 183 350 178 351 174 C353 180 347 184 347 186 C347 195 339 199 331 195 C323 203 313 199 309 193 C298 196 292 187 295 177 Z';

const santaCap = () => `
${fill(crown, C.red, 5)}
${fill(fold, C.redDark, 0)}${fill(lowerFold, C.redDark, 0)}
${stroke('M77 147 C89 117 108 94 128 80', 4, '#E96450')}
${stroke('M195 66 C211 69 220 80 228 95', 3)}
${fill(cuff, C.snow, 5)}${fill(cuffShade, C.shade, 0)}
${stroke('M44 208 Q50 201 59 204 M214 188 Q222 184 229 187', 3, C.shade)}
${fill(pom, C.snow, 5)}${fill(pomShade, C.shade, 0)}`;

const hat = (tilt = 0) => `<g transform="rotate(${tilt} 200 120) translate(103 -6) scale(.58 .56)">${santaCap()}</g>`;

const elfHat = () => `<g>
<path d="M126 120 L151 53 L201 24 L241 55 L267 91 L313 100 L286 122 Z" fill="${C.pine}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M151 53 L201 24 L193 80 Z" fill="#0E3928"/>
<path d="M123 111 L283 105 L291 124 L132 140 L115 126 Z" fill="${C.red}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M144 121 L267 113" stroke="${C.gold}" stroke-width="5" stroke-dasharray="16 10"/>
<circle cx="315" cy="101" r="14" fill="${C.gold}" stroke="${C.ink}" stroke-width="5"/>
</g>`;

const beardLocks = () => `
${fill('M15 14 C21 28 40 35 70 38 C104 41 124 44 160 44 C196 44 216 41 250 38 C280 35 299 28 305 14 C316 39 314 68 303 88 C319 106 315 132 298 145 C306 169 291 191 270 201 C271 224 252 241 228 240 C211 250 184 250 160 244 C136 250 109 250 92 240 C68 241 49 224 50 201 C29 191 14 169 22 145 C5 132 1 106 17 88 C6 68 4 39 15 14 Z', C.snow, 6)}
${fill('M25 137 Q42 166 67 164 Q70 194 98 207 Q109 231 136 229 Q160 241 184 229 Q211 231 222 207 Q250 194 253 164 Q278 166 295 137 Q291 178 267 189 Q267 219 229 230 Q198 244 160 238 Q122 244 91 230 Q53 219 53 189 Q29 178 25 137 Z', C.shade, 0)}
${stroke('M51 104 Q53 122 70 128 M250 104 Q267 122 269 139 M104 155 Q112 171 130 174 M190 174 Q208 171 216 155', 4, C.shade)}`;
const whiskers = () => `
${fill('M90 31 C73 9 54 19 42 31 C32 42 22 45 9 32 C12 55 27 68 48 65 Q73 65 90 46 Q108 66 132 64 C152 62 166 47 171 29 C156 43 145 40 134 30 C118 15 102 13 90 31 Z', C.snow, 5)}
${stroke('M24 50 Q40 62 58 52 M122 51 Q141 60 154 48', 4, C.shade)}`;
const beard = () => `<g transform="translate(122 165) scale(.55 .49)">${beardLocks()}</g>`;
const moustache = () => `<g transform="translate(145 176) scale(.62 .48)">${whiskers()}</g>`;

const face = ({ eye = 'open', mouth = 'grin', brow = 'level', cheeks = true } = {}) => `<g>
<path d="M136 151 Q147 110 198 104 Q252 108 267 154 L255 199 Q235 225 199 226 Q163 224 142 198Z" fill="${C.cream}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
${cheeks ? `<path d="M145 187 Q158 175 174 190 Q158 206 145 187Z" fill="${C.gold}" opacity=".65"/><path d="M228 190 Q244 175 257 187 Q244 206 228 190Z" fill="${C.gold}" opacity=".65"/>` : ''}
${eye === 'closed'
  ? `${stroke('M162 158 Q176 148 190 158', 5)}${stroke('M210 158 Q224 148 238 158', 5)}`
  : eye === 'wink'
    ? `${el(176, 160, 13, 16, C.snow, 4)}${circle(179, 162, 5, C.ink, 0)}${circle(181, 159, 2, C.snow, 0)}${stroke('M210 158 Q224 148 238 158', 5)}`
    : `${el(176, 160, 13, 16, C.snow, 4)}${circle(179, 162, 5, C.ink, 0)}${circle(181, 159, 2, C.snow, 0)}${el(224, 160, 13, 16, C.snow, 4)}${circle(227, 162, 5, C.ink, 0)}${circle(229, 159, 2, C.snow, 0)}`}
${brow === 'raised'
  ? `${stroke('M158 134 Q174 124 192 134', 6)}${stroke('M210 128 Q226 118 242 130', 6)}`
  : `${stroke('M160 138 Q175 130 190 138', 6)}${stroke('M210 136 Q225 128 240 136', 6)}`}
<path d="M190 183 L201 174 L212 184 L201 193Z" fill="${C.creamDeep}" stroke="${C.ink}" stroke-width="4"/>
${mouth === 'laugh'
  ? `${fill('M166 198 Q200 236 234 198 Q200 208 166 198 Z', C.redDark, 4)}${stroke('M178 201 Q200 210 222 201', 3, C.snow)}`
  : mouth === 'wavy'
    ? stroke('M176 204 Q188 194 200 204 Q212 214 224 204', 5)
    : `${fill('M170 198 Q200 224 230 198 Q200 208 170 198 Z', C.redDark, 4)}`}
</g>`;

const legs = () => `<g>
<path d="M159 352 L178 352 L170 405 L148 405Z" fill="${C.ink}"/>
<path d="M222 352 L241 352 L251 405 L229 405Z" fill="${C.ink}"/>
<path d="M130 397 L171 391 L183 420 L128 426Z" fill="${C.ink}"/>
<path d="M227 394 L270 399 L274 425 L220 420Z" fill="${C.ink}"/>
<path d="M137 414 L173 409 M229 410 L265 414" stroke="${C.cream}" stroke-width="4"/>
</g>`;

const coat = () => `<g>
<path d="M139 255 L194 242 L261 260 L292 357 L205 374 L108 357Z" fill="${C.red}" stroke="${C.ink}" stroke-width="6" stroke-linejoin="round"/>
<path d="M139 255 L194 242 L184 358 L108 357Z" fill="${C.redDark}" opacity=".28"/>
<path d="M114 301 L283 294 L289 324 L116 333Z" fill="${C.ink}"/>
<path d="M186 295 L216 294 L218 328 L185 330Z" fill="${C.gold}" stroke="${C.ink}" stroke-width="4"/>
${legs()}
</g>`;

const glove = (x, y, kind = 'open') => `<g transform="translate(${x} ${y})">
<path d="M-17 -7 L-8 -19 L8 -18 L18 -4 L13 15 L-5 20 L-19 9Z" fill="${C.snow}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
${kind === 'thumb'
  ? `${fill('M8 -4 Q26 -14 22 -30 Q16 -40 8 -30 L2 -10 Z', C.snow, 3)}`
  : kind === 'wave'
    ? `${stroke('M-10 -8 L-16 -22', 3)}${stroke('M0 -12 L0 -28', 3)}${stroke('M10 -8 L16 -22', 3)}`
    : `${stroke('M-8 -8 L-12 -18', 3)}${stroke('M2 -10 L2 -20', 3)}${stroke('M10 -6 L14 -16', 3)}`}
</g>`;

const arm = (d) => stroke(d, 16, C.ink);

/* ------------------------------------------------------------------ */
/* Santa poses                                                         */
/* ------------------------------------------------------------------ */

const santa = {
  waving: () => svg(400, 440, `${coat()}
${arm('M140 292 Q104 312 98 346')}${glove(96, 350)}
${arm('M260 290 Q314 276 326 214')}${glove(328, 206, 'wave')}
${face()}${beard()}${moustache()}${hat()}`),

  camera: () => svg(400, 440, `${coat()}
${arm('M142 292 Q112 268 138 242')}${glove(140, 238)}
${arm('M258 292 Q292 268 266 242')}${glove(264, 238)}
${face({ eye: 'wink' })}${beard()}${moustache()}${hat()}
${fill('M146 248 L254 248 L262 316 L138 316 Z', C.ink, 4)}
${fill('M154 256 L246 256 L250 288 L150 288 Z', C.creamDeep, 3)}
${circle(200, 302, 12, C.pine, 3)}${circle(200, 302, 5, C.snow, 0)}
${circle(246, 264, 4, C.gold, 0)}`),

  'thumbs-up': () => svg(400, 440, `${coat()}
${arm('M140 292 Q104 312 98 346')}${glove(96, 350)}
${arm('M260 290 Q306 280 306 238')}${glove(308, 230, 'thumb')}
${face({ eye: 'wink' })}${beard()}${moustache()}${hat(-4)}`),

  peeking: () => svg(400, 440, `${coat()}
${arm('M270 286 Q302 300 314 334')}${glove(316, 338)}
${face({ eye: 'open', brow: 'raised' })}${beard()}${moustache()}${hat(9)}
${star(58, 96, 14)}${star(342, 150, 9)}`),

  laughing: () => svg(400, 440, `${coat()}
${arm('M140 292 Q100 278 92 232')}${glove(90, 224, 'wave')}
${arm('M260 292 Q304 280 314 236')}${glove(316, 228, 'wave')}
${face({ eye: 'closed', mouth: 'laugh' })}${beard()}${moustache()}${hat(-6)}`),

  celebrating: () => svg(400, 440, `${coat()}
${arm('M140 288 Q96 258 88 196')}${glove(86, 188, 'wave')}
${arm('M260 288 Q310 258 318 196')}${glove(320, 188, 'wave')}
${face({ mouth: 'laugh' })}${beard()}${moustache()}${hat()}
${star(50, 120, 18)}${star(350, 118, 16)}${star(330, 60, 10)}${star(70, 62, 8)}`),

  confused: () => svg(400, 440, `${coat()}
${arm('M140 292 Q104 312 98 346')}${glove(96, 350)}
${arm('M260 292 Q300 300 306 334')}${glove(308, 338)}
${face({ mouth: 'wavy', brow: 'raised' })}${beard()}${moustache()}${hat(14)}
${stroke('M334 128 Q352 110 342 92 Q334 78 348 72', 6, C.gold)}${circle(348, 66, 4, C.gold, 0)}`),
};

/* ------------------------------------------------------------------ */
/* Rudolph and Elf                                                     */
/* ------------------------------------------------------------------ */

const antlers = () => `<g>
${stroke('M164 108 Q140 70 128 34', 12)}${stroke('M128 34 Q104 24 96 40', 9)}${stroke('M136 58 Q108 56 104 72', 8)}
${stroke('M236 108 Q260 70 272 34', 12)}${stroke('M272 34 Q296 24 304 40', 9)}${stroke('M264 58 Q292 56 296 72', 8)}
</g>`;

const rudolphHead = () => `<g>
${antlers()}
${fill('M182 216 Q200 230 218 216 L220 276 Q200 286 180 276 Z', C.creamDeep)}
${el(200, 168, 72, 62, C.creamDeep)}
${el(176, 158, 12, 14, C.snow, 4)}${circle(179, 160, 5, C.ink, 0)}
${el(224, 158, 12, 14, C.snow, 4)}${circle(227, 160, 5, C.ink, 0)}
${stroke('M158 134 Q174 126 190 136', 5)}${stroke('M210 136 Q226 126 242 134', 5)}
${el(200, 200, 38, 26, C.cream, 4)}
${circle(200, 194, 17, C.red, 4)}${circle(194, 188, 4, C.snow, 0)}
${stroke('M182 218 Q200 228 218 218', 4)}
</g>`;

const rudolph = () => svg(400, 440, `${fill('M146 270 Q200 252 254 270 L282 366 Q200 390 118 366 Z', C.pine)}
${fill('M124 314 Q200 304 276 314 L278 340 Q200 350 122 340 Z', C.red, 0)}
${legs()}
${arm('M146 292 Q112 310 104 342')}${glove(102, 346)}
${arm('M254 292 Q290 310 298 342')}${glove(300, 346)}
${rudolphHead()}
${star(60, 110, 12)}${star(344, 140, 9)}`);

const elfHead = () => `<g>
${fill('M182 214 Q200 228 218 214 L220 276 Q200 286 180 276 Z', C.cream)}
${fill('M132 204 Q112 190 118 174 Q134 168 146 186 Z', C.creamDeep, 4)}
${fill('M268 204 Q288 190 282 174 Q266 168 254 186 Z', C.creamDeep, 4)}
${el(200, 168, 70, 62, C.cream)}
${el(176, 160, 12, 15, C.snow, 4)}${circle(179, 162, 5, C.ink, 0)}${circle(181, 159, 2, C.snow, 0)}
${el(224, 160, 12, 15, C.snow, 4)}${circle(227, 162, 5, C.ink, 0)}${circle(229, 159, 2, C.snow, 0)}
${stroke('M160 136 Q175 128 190 136', 5)}${stroke('M210 134 Q225 126 240 134', 5)}
${el(200, 186, 9, 7, C.creamDeep, 3)}
${fill('M172 200 Q200 222 228 200 Q200 210 172 200 Z', C.redDark, 3)}
${elfHat()}
</g>`;

const elf = () => svg(400, 440, `${fill('M146 272 Q200 252 254 272 L282 366 Q200 390 118 366 Z', C.pine)}
${fill('M122 314 Q200 304 278 314 L280 340 Q200 350 120 340 Z', C.red, 0)}
${fill('M186 310 L214 310 L214 344 L186 344 Z', C.gold, 3)}
${legs()}
${arm('M146 292 Q112 310 104 342')}${glove(102, 346)}
${arm('M254 292 Q290 310 298 342')}${glove(300, 346)}
${elfHead()}`);

/* ------------------------------------------------------------------ */
/* Faces for character selectors and OG avatars                        */
/* ------------------------------------------------------------------ */

// Scale the shared 400-unit head geometry into a 200-unit selector tile.
const faceTile = (kind) => {
  const head =
    kind === 'santa'
      ? `${face()}${beard()}${moustache()}${hat()}`
      : kind === 'rudolph'
        ? rudolphHead()
        : elfHead();
  return svg(200, 200, `<g transform="translate(-30 -9) scale(0.65)">${head}</g>`);
};

/* ------------------------------------------------------------------ */
/* Logos, wordmark and decorations                                     */
/* ------------------------------------------------------------------ */

const innerSvg = source => source.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const poster = innerSvg(readFileSync(join(artDir, 'wordmark.svg'), 'utf8'));
const logoHorizontal = () => svg(550, 230, `<g transform="translate(7 12)">${poster}</g>
<g transform="translate(344 2) scale(.51)">${innerSvg(santa.waving())}</g>`, 'Santify Me! logo');

const logoStacked = () => svg(380, 450, `<g transform="translate(7 4)">${poster}</g>
<g transform="translate(75 208) scale(.55)">${innerSvg(santa.waving())}</g>`, 'Santify Me! logo');

const starSvg = () => svg(100, 100, star(50, 50, 38));
const snowflakeSvg = () => {
  let body = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x1 = 50 + Math.cos(a) * 38, y1 = 50 + Math.sin(a) * 38;
    const x2 = 50 + Math.cos(a) * 14, y2 = 50 + Math.sin(a) * 14;
    body += stroke(`M50 50 L${x1.toFixed(1)} ${y1.toFixed(1)}`, 6);
    body += stroke(`M${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2 + Math.cos(a + 0.7) * 12).toFixed(1)} ${(y2 + Math.sin(a + 0.7) * 12).toFixed(1)}`, 4);
    body += stroke(`M${x2.toFixed(1)} ${y2.toFixed(1)} L${(x2 + Math.cos(a - 0.7) * 12).toFixed(1)} ${(y2 + Math.sin(a - 0.7) * 12).toFixed(1)}`, 4);
  }
  return svg(100, 100, body);
};
const sparkleSvg = () => svg(100, 100, `${star(50, 50, 30)}${star(78, 22, 12)}${star(20, 76, 9)}`);

const frameSvg = () => svg(600, 600, `
${fill('M14 120 Q14 14 120 14 L120 34 Q34 34 34 120 Z', C.ink, 0)}
${fill('M480 14 Q586 14 586 120 L566 120 Q566 34 480 34 Z', C.ink, 0)}
${fill('M586 480 Q586 586 480 586 L480 566 Q566 566 566 480 Z', C.ink, 0)}
${fill('M120 586 Q14 586 14 480 L34 480 Q34 566 120 566 Z', C.ink, 0)}
${star(50, 50, 16)}${star(550, 50, 16)}${star(550, 550, 16)}${star(50, 550, 16)}`);

/* ------------------------------------------------------------------ */
/* Wearable accessories — anchor is a fraction of the viewBox          */
/* ------------------------------------------------------------------ */

// Screen-print style halftone dots, used as a clipped shading layer on the hats.
const halftone = (id, colour, opacity = 0.38) =>
  `<defs><pattern id="${id}" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2" fill="${colour}" opacity="${opacity}"/></pattern></defs>`;

// The realistic camera treatment uses the same seams, with a directional velvet
// sheen and a fine irregular fleece edge instead of the printed ink contour.
const velvetCap = () => `<defs>
  <linearGradient id="velvet" x2=".85" y2=".6"><stop stop-color="#751421"/><stop offset=".3" stop-color="#D54849"/><stop offset=".55" stop-color="#AE202C"/><stop offset=".8" stop-color="#881624"/><stop offset="1" stop-color="#BF3440"/></linearGradient>
  <linearGradient id="fleece" x2=".06" y2="1"><stop stop-color="#D9CCBC"/><stop offset=".28" stop-color="#FFFCF5"/><stop offset=".58" stop-color="#F4EDE0"/><stop offset="1" stop-color="#B6A899"/></linearGradient>
  <radialGradient id="wool" cx=".36" cy=".3" r=".76"><stop stop-color="#FFFCF5"/><stop offset=".6" stop-color="#F1E9DD"/><stop offset="1" stop-color="#B7A99A"/></radialGradient>
  <linearGradient id="nap" x2=".86" y2=".7"><stop stop-color="#F67568" stop-opacity=".05"/><stop offset=".5" stop-color="#EE726A" stop-opacity=".55"/><stop offset="1" stop-color="#F67568" stop-opacity="0"/></linearGradient>
  <filter id="cloth-grain"><feTurbulence baseFrequency=".55 .31" numOctaves="2" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 .35  0 0 0 0 .09  0 0 0 0 .12  .24 0 0 0 0"/><feComposite in2="SourceGraphic" operator="in"/><feBlend in2="SourceGraphic" mode="multiply"/></filter>
  <filter id="pile"><feTurbulence baseFrequency=".42 .25" numOctaves="3" seed="11" result="grain"/><feColorMatrix in="grain" type="saturate" values="0"/><feComposite in2="SourceGraphic" operator="in" result="fibres"/><feBlend in="SourceGraphic" in2="fibres" mode="soft-light"/><feDisplacementMap in2="grain" scale="5"/></filter>
</defs>
<g filter="url(#cloth-grain)"><path d="${crown}" fill="url(#velvet)"/>
<path d="M58 184 Q83 91 150 62 C104 99 89 157 58 184 Z M91 183 C132 152 170 152 208 120 Q177 159 91 183 Z M224 48 C257 70 267 111 292 138 Q257 111 243 77 Z" fill="url(#nap)"/><path d="${fold}" fill="#680E1C" opacity=".63"/>
<path d="${lowerFold}" fill="#701321" opacity=".44"/>
</g><g filter="url(#pile)"><path d="${cuff}" fill="url(#fleece)"/><path d="${pom}" fill="url(#wool)"/></g>`;

const accessories = {
  // Padded viewBoxes: every pom, star and bell sits fully inside the canvas.
  'accessory-santa-hat': () => svg(360, 280, santaCap()),
  'accessory-santa-hat-subtle': () => svg(360, 250,
    `<g transform="translate(11 42) scale(.95 .73)">${santaCap()}</g>`),

  'accessory-santa-hat-realistic': () => svg(600, 440,
    `<g transform="translate(0 -3) scale(1.66 1.60)">${velvetCap()}</g>`),
  'accessory-santa-hat-subtle-realistic': () => svg(600, 360,
    `<g transform="translate(10 45) scale(1.61 1.12)">${velvetCap()}</g>`),
  'accessory-beard': () => svg(320, 250, beardLocks()),
  'accessory-moustache': () => svg(180, 80, whiskers()),
  'accessory-cheeks': () => svg(240, 90, `
<ellipse cx="52" cy="45" rx="44" ry="32" fill="${C.red}" opacity="0.42"/>
<ellipse cx="188" cy="45" rx="44" ry="32" fill="${C.red}" opacity="0.42"/>
${stroke('M24 45 Q52 22 80 45', 3, C.red, 'opacity="0.5"')}
${stroke('M160 45 Q188 22 216 45', 3, C.red, 'opacity="0.5"')}`),
  'accessory-antlers': () => svg(360, 250, `
<defs>
  <linearGradient id="caramel" x2="0" y2="1">
    <stop stop-color="#ffce83"/><stop offset=".55" stop-color="#b86a37"/><stop offset="1" stop-color="#73371e"/>
  </linearGradient>
</defs>
<g id="tine">
${fill('M118 220Q111 186 86 167Q40 145 20 108C9 86 26 77 39 94Q55 114 75 123Q55 83 62 34C65 10 85 11 85 34Q84 61 94 84Q110 72 113 47C116 26 134 28 135 49Q135 87 104 111Q108 132 123 151Q140 143 142 119C144 101 162 100 163 123Q164 158 138 179L150 213Q135 232 118 220Z','url(#caramel)',6)}
${stroke('M72 34Q67 85 90 128M28 101Q45 132 82 147M125 46Q125 63 116 77',5,'#ffe3ac')}
${stroke('M105 168Q119 180 128 206',5,'#e9a354')}
${fill('M108 201L142 188L149 206L114 219Z',C.red,4)}
${circle(115,211,12,C.gold,4)}${stroke('M109 210L120 206',3,C.cream)}
</g><use href="#tine" transform="translate(360) scale(-1 1)"/>`),
  'accessory-antlers-realistic': () => svg(600, 480, `
<defs>
  <linearGradient id="antler-bone" x1="0" y1="1" x2=".72" y2="0">
    <stop offset="0" stop-color="#2d160d"/><stop offset=".28" stop-color="#6c3e23"/>
    <stop offset=".54" stop-color="#a17851"/><stop offset=".76" stop-color="#53301d"/><stop offset="1" stop-color="#d5b98e"/>
  </linearGradient>
  <filter id="antler-shadow" x="-20%" y="-15%" width="140%" height="145%"><feDropShadow dx="2" dy="7" stdDeviation="6" flood-color="#160d08" flood-opacity=".46"/></filter>
  <filter id="bone-texture" x="-15%" y="-15%" width="130%" height="130%">
    <feTurbulence type="fractalNoise" baseFrequency=".025 .18" numOctaves="4" seed="31" result="grain"/>
    <feDisplacementMap in="SourceGraphic" in2="grain" scale="5" result="displaced"/>
    <feColorMatrix in="grain" type="saturate" values="0" result="gray"/>
    <feComposite in="gray" in2="SourceAlpha" operator="in" result="masked"/>
    <feBlend in="displaced" in2="masked" mode="soft-light"/>
  </filter>
</defs>
<g fill="none" stroke="url(#antler-bone)" stroke-linecap="round" stroke-linejoin="round" filter="url(#antler-shadow)">
  <g filter="url(#bone-texture)">
    <path d="M202 444 Q176 379 164 312 Q134 240 121 156 Q112 91 82 36" stroke-width="34"/>
    <path d="M145 254 Q87 231 48 177" stroke-width="27"/>
    <path d="M126 176 Q71 150 45 99" stroke-width="24"/>
    <path d="M103 93 Q76 61 73 29" stroke-width="20"/>
    <path d="M171 320 Q126 313 91 284" stroke-width="24"/>
    <path d="M398 444 Q424 379 436 312 Q466 240 479 156 Q488 91 518 36" stroke-width="34"/>
    <path d="M455 254 Q513 231 552 177" stroke-width="27"/>
    <path d="M474 176 Q529 150 555 99" stroke-width="24"/>
    <path d="M497 93 Q524 61 527 29" stroke-width="20"/>
    <path d="M429 320 Q474 313 509 284" stroke-width="24"/>
  </g>
  <path d="M198 425 Q178 362 171 307 M402 425 Q422 362 429 307" stroke="#d6bb91" stroke-width="7" opacity=".48"/>
  <path d="M126 174 Q77 147 50 103 M474 174 Q523 147 550 103" stroke="#e5cda8" stroke-width="5" opacity=".4"/>
</g>`),
  'accessory-ears': () => svg(360, 150, `
<g id="ear">
${fill('M83 103C44 112 12 84 6 25Q47 22 68 49L70 40Q91 62 83 103Z','#b46535',6)}
${fill('M77 98Q36 95 20 43Q64 46 77 98Z','#ffc1a7',3)}
${stroke('M39 57Q53 61 61 78',5,'#d8796c')}
${stroke('M18 33Q36 32 49 41',4,'#ffc985')}
</g><use href="#ear" transform="translate(360) scale(-1 1)"/>`),
  'accessory-nose': () => svg(100, 100, `
<defs><radialGradient id="ruby" cx=".36" cy=".27" r=".72">
  <stop stop-color="#ff9668"/><stop offset=".45" stop-color="#ff3434"/><stop offset=".8" stop-color="#d10a24"/><stop offset="1" stop-color="#8b0b2c"/>
</radialGradient></defs>
${el(50,50,43,39,'url(#ruby)',5)}
${stroke('M23 40Q26 28 40 26',8,'#fff5d9')}
${circle(51,25,3,'#fff5d9',0)}
${stroke('M58 78Q72 76 78 65',4,'#ff7372')}`),
  'accessory-elf-hat': () => svg(360, 280, `
${halftone('elf-dots', C.gold, 0.25)}
<path d="M41 216 L83 92 L176 28 L236 70 L267 125 L319 151 L298 194Z" fill="${C.pine}" stroke="${C.ink}" stroke-width="7" stroke-linejoin="round"/>
<path d="M83 92 L176 28 L162 137Z" fill="#0E3928"/>
<path d="M41 216 L83 92 L176 28 L236 70 L267 125 L319 151 L298 194Z" fill="url(#elf-dots)"/>
<path d="M31 204 L299 190 L327 215 L307 244 L63 254 L25 232Z" fill="${C.red}" stroke="${C.ink}" stroke-width="7" stroke-linejoin="round"/>
<path d="M66 228 L284 214" stroke="${C.gold}" stroke-width="7" stroke-dasharray="18 12"/>
<path d="M314 141 L338 149 L348 171 L336 193 L311 196 L294 176 L297 154Z" fill="${C.gold}" stroke="${C.ink}" stroke-width="7" stroke-linejoin="round"/>
${star(190, 75, 15)}`),
  'accessory-elf-ears': () => svg(360, 150, `
<path d="M87 80 L60 106 L29 50 L37 24 L84 50Z" fill="${C.creamDeep}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M273 80 L300 106 L331 50 L323 24 L276 50Z" fill="${C.creamDeep}" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
<path d="M74 68 L42 44 L61 87Z M286 68 L318 44 L299 87Z" fill="${C.red}" opacity=".62"/>`),

  'accessory-santa-outfit': () => svg(700, 640, `
<defs>
  <linearGradient id="coat-red" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8d1018"/><stop offset=".25" stop-color="#d33636"/>
    <stop offset=".55" stop-color="#a91620"/><stop offset=".78" stop-color="#e44942"/><stop offset="1" stop-color="#790a12"/>
  </linearGradient>
  <linearGradient id="coat-fur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f1eadd"/><stop offset="1" stop-color="#c9bcaa"/></linearGradient>
  <filter id="coat-shadow" x="-10%" y="-12%" width="120%" height="130%"><feDropShadow dx="2" dy="8" stdDeviation="8" flood-color="#1c0e0d" flood-opacity=".42"/></filter>
  <filter id="coat-cloth"><feTurbulence type="fractalNoise" baseFrequency=".025 .18" numOctaves="3" seed="14" result="n"/><feColorMatrix in="n" type="saturate" values="0" result="gray"/><feComposite in="gray" in2="SourceAlpha" operator="in" result="masked"/><feBlend in="SourceGraphic" in2="masked" mode="soft-light"/></filter>
  <filter id="coat-fuzz" x="-12%" y="-18%" width="124%" height="136%"><feTurbulence type="fractalNoise" baseFrequency=".035 .25" numOctaves="4" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="8"/></filter>
</defs>
<g filter="url(#coat-shadow)">
  <path d="M24 622 L42 164 Q67 83 176 55 L265 28 L307 122 L350 151 L393 122 L435 28 L524 55 Q633 83 658 164 L676 622Z" fill="url(#coat-red)" filter="url(#coat-cloth)"/>
  <path d="M42 164 Q98 89 190 68 L171 622 L24 622Z" fill="#740b13" opacity=".3"/>
  <path d="M658 164 Q602 89 510 68 L529 622 L676 622Z" fill="#f05b50" opacity=".18"/>
  <path d="M265 28 Q282 92 350 151 Q320 198 282 225 Q244 154 220 67Z" fill="url(#coat-fur)" filter="url(#coat-fuzz)"/>
  <path d="M435 28 Q418 92 350 151 Q380 198 418 225 Q456 154 480 67Z" fill="url(#coat-fur)" filter="url(#coat-fuzz)"/>
  <path d="M335 151 L365 151 L375 622 L325 622Z" fill="url(#coat-fur)" filter="url(#coat-fuzz)"/>
  <path d="M33 411 Q351 374 667 411 L662 486 Q351 458 38 490Z" fill="#211d1c"/>
  <rect x="301" y="392" width="98" height="104" rx="12" fill="${C.gold}" stroke="#5b4216" stroke-width="9"/>
  <rect x="325" y="416" width="50" height="56" rx="5" fill="#2a2421"/>
  <circle cx="350" cy="264" r="14" fill="#2a2421"/><circle cx="350" cy="333" r="14" fill="#2a2421"/>
  <path d="M83 172 Q69 354 83 590 M617 172 Q631 354 617 590" fill="none" stroke="#ff7468" stroke-width="11" opacity=".28"/>
</g>`),

  'accessory-elf-outfit': () => svg(700, 640, `
<defs>
  <linearGradient id="elf-green" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#082f22"/><stop offset=".26" stop-color="#176342"/>
    <stop offset=".56" stop-color="#0c422e"/><stop offset=".8" stop-color="#23825a"/><stop offset="1" stop-color="#082b20"/>
  </linearGradient>
  <linearGradient id="elf-red" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8e1019"/><stop offset=".5" stop-color="#d83939"/><stop offset="1" stop-color="#760a12"/></linearGradient>
  <filter id="elf-shadow" x="-10%" y="-12%" width="120%" height="130%"><feDropShadow dx="2" dy="8" stdDeviation="8" flood-color="#07130d" flood-opacity=".44"/></filter>
  <filter id="elf-cloth"><feTurbulence type="fractalNoise" baseFrequency=".03 .2" numOctaves="3" seed="26" result="n"/><feColorMatrix in="n" type="saturate" values="0" result="gray"/><feComposite in="gray" in2="SourceAlpha" operator="in" result="masked"/><feBlend in="SourceGraphic" in2="masked" mode="soft-light"/></filter>
</defs>
<g filter="url(#elf-shadow)">
  <path d="M24 622 L42 164 Q68 83 181 53 L265 27 L304 116 L350 151 L396 116 L435 27 L519 53 Q632 83 658 164 L676 622Z" fill="url(#elf-green)" filter="url(#elf-cloth)"/>
  <path d="M42 164 Q92 98 184 66 L168 622 L24 622Z" fill="#041f17" opacity=".32"/>
  <path d="M265 27 Q286 89 350 151 L285 231 L218 66Z" fill="url(#elf-red)"/>
  <path d="M435 27 Q414 89 350 151 L415 231 L482 66Z" fill="url(#elf-red)"/>
  <path d="M254 49 L286 119 L310 94 L350 151 L390 94 L414 119 L446 49" fill="none" stroke="${C.gold}" stroke-width="14" stroke-linejoin="round"/>
  <path d="M34 410 Q350 378 666 410 L661 486 Q350 459 39 489Z" fill="#2a2421"/>
  <rect x="301" y="391" width="98" height="103" rx="12" fill="${C.gold}" stroke="#5b4216" stroke-width="9"/>
  <rect x="325" y="416" width="50" height="54" rx="5" fill="#2a2421"/>
  <circle cx="350" cy="262" r="13" fill="${C.gold}"/><circle cx="350" cy="330" r="13" fill="${C.gold}"/>
  <path d="M74 190 L151 230 M66 280 L161 324 M626 190 L549 230 M634 280 L539 324" stroke="${C.red}" stroke-width="28" opacity=".9"/>
  <path d="M84 190 L151 224 M76 280 L158 317 M616 190 L549 224 M624 280 L542 317" stroke="${C.snow}" stroke-width="9" opacity=".78"/>
</g>`),

  // 1950s screen-print textures for the app background.
  'paper-grain': () => svg(160, 160, `
<filter id="paper"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
<rect width="160" height="160" filter="url(#paper)" opacity="0.24"/>`),
  'halftone': () => svg(24, 24, `
<circle cx="6" cy="6" r="2.2" fill="${C.ink}" opacity="0.05"/>
<circle cx="18" cy="18" r="2.2" fill="${C.ink}" opacity="0.05"/>`),
};

/* ------------------------------------------------------------------ */
/* Icons and social image                                              */
/* ------------------------------------------------------------------ */

const iconMark = (maskable = false) => {
  const s = maskable ? 0.68 : 1;
  const t = maskable ? 82 : 0;
  return `<g transform="translate(${t} ${t}) scale(${s})">
${circle(256, 256, 250, C.red, 0)}
<g transform="translate(-8 26) scale(1.2)">${hat()}</g>
${el(256, 268, 124, 108, C.cream, 8)}
${el(212, 254, 22, 26, C.snow, 7)}${circle(219, 258, 9, C.ink, 0)}
${el(300, 254, 22, 26, C.snow, 7)}${circle(307, 258, 9, C.ink, 0)}
${circle(256, 286, 16, C.creamDeep, 6)}
${fill('M188 310 Q256 364 324 310 Q256 334 188 310 Z', C.snow, 6)}
</g>`;
};

const iconSource = () => svg(512, 512, iconMark(), 'Santify Me! app icon');
const iconMaskable = () => svg(512, 512, iconMark(true), 'Santify Me! app icon');
const favicon = () => svg(64, 64, `<g transform="scale(0.125)">${iconMark()}</g>`, 'Santify Me!');

const ogImage = () => {
  const avatars = ['santa', 'rudolph', 'elf'].map((kind, i) => `
<g transform="translate(${710 + i * 150} 250)">
${circle(75, 75, 72, C.cream, 6)}
<g transform="translate(-25 -34) scale(0.5)">${faceTile(kind).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</g>
</g>`).join('');
  return svg(1200, 630, `
${fill('M0 0 L1200 0 L1200 630 L0 630 Z', C.cream, 0)}
${star(80, 90, 34)}${star(1120, 120, 26)}${star(1080, 540, 16)}${star(120, 550, 20)}
<g transform="translate(85 52) scale(1.44)">${poster}</g>
<g transform="translate(172 348) scale(.55)">${santa.waving().replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</g>
<text x="70" y="620" font-family="system-ui, sans-serif" font-size="30" font-weight="700" fill="${C.ink}">Free Christmas profile pictures. 100% festive. 0% uploaded.</text>
${avatars}`, 'Santify Me! social preview');
};

/* ------------------------------------------------------------------ */
/* Write everything                                                    */
/* ------------------------------------------------------------------ */

const write = (dir, name, content) => writeFileSync(join(dir, `${name}.svg`), content);
for (const [name, fn] of Object.entries(santa)) write(artDir, `santa-${name}`, fn());
write(artDir, 'rudolph', rudolph());
write(artDir, 'elf', elf());
for (const kind of ['santa', 'rudolph', 'elf']) write(artDir, `face-${kind}`, faceTile(kind));
write(artDir, 'logo-horizontal', logoHorizontal());
write(artDir, 'logo-stacked', logoStacked());
write(artDir, 'star', starSvg());
write(artDir, 'snowflake', snowflakeSvg());
write(artDir, 'sparkle', sparkleSvg());
write(artDir, 'camera-frame', frameSvg());
for (const [name, fn] of Object.entries(accessories)) write(artDir, name, fn());
write(artDir, 'og-image', ogImage());
write(iconDir, 'icon-source', iconSource());
write(iconDir, 'icon-maskable-source', iconMaskable());
write(iconDir, 'favicon', favicon());

console.log('Brand SVG kit written to public/art and public/icons');
