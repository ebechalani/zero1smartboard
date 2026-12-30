/**
 * Drawing of the ZERO1 Smart Board, in relief.
 *
 * The drawing follows docs/PINOUT.md "Physical layout": a purple PCB with the
 * UNO section top-left, the 16x2 LCD bottom-left, the ZERO1 logo top-right,
 * two rows of on-board modules in a grid, and the right edge carrying the
 * MOTOR screw terminal and the SERVO / ULTRASONIC / DHT22 plug-in headers.
 * The external parts that plug into those headers (SG90 servo, HC-SR04,
 * DHT22 module, DC motor) are drawn in a row under the logo so that they can
 * be animated.
 *
 * How the 3D works, like a paper model: the first sheet (`#z1-board`) is the
 * PCB with its silkscreen, pads and labels, and every control a student can
 * reach with the keyboard. What stands on it is cut into slices, one on each of
 * a pile of transparent sheets (its outline, in the colour of its sides), with
 * the part as seen from above, its face, on the last one. style.css puts the
 * sheets above each other (`--z`) and turns the whole stack; board-scene.ts
 * moves it with the pointer. In the flat view the slices are hidden and the
 * faces lie on the PCB: the plain drawing from above. No WebGL: it runs on any
 * laptop, and everything stays an element with an id.
 *
 * Every sheet is an `<svg>` that is only as large as the part it belongs to
 * (its viewBox is that area, so all of them share the coordinates of the
 * board). With sheets across the whole board, a computer without a graphics
 * card would move a hundred times the pixels for the same picture.
 *
 * Everything the board view animates carries a stable id from BOARD_IDS. The
 * markup is produced by small helpers so coordinates stay easy to adjust.
 */

/** Size of the drawing's viewBox (user units). */
export const BOARD_VIEWBOX = { width: 1000, height: 500 } as const;

/** Geometry of the LCD glass, shared with the view for cursor / custom-glyph placement. */
export const LCD_GEOMETRY = {
  cols: 16,
  rows: 2,
  /** Left edge of column 0. */
  x0: 60,
  /** Top edge of each row. */
  rowY: [327, 369],
  /** Distance between two columns. */
  pitch: 20,
  cellW: 18,
  cellH: 34,
  /** Baseline offset of the glyph inside its cell. */
  baseline: 27,
  fontSize: 26,
  /** Custom 5x8 glyphs: pixel size and pitch inside a cell, and the offset of the first pixel. */
  pixel: { w: 3, h: 3.5, pitchX: 3.4, pitchY: 4, x0: 0.5, y0: 1 },
} as const;

/** Ids of every dynamic element in BOARD_MARKUP. */
export const BOARD_IDS = {
  root: 'z1-board',
  // UNO indicator LEDs (each has a matching '-glow' element)
  ledOn: 'z1-led-on',
  ledOnGlow: 'z1-led-on-glow',
  ledL: 'z1-led-l',
  ledLGlow: 'z1-led-l-glow',
  ledTx: 'z1-led-tx',
  ledTxGlow: 'z1-led-tx-glow',
  ledRx: 'z1-led-rx',
  ledRxGlow: 'z1-led-rx-glow',
  // LED row
  ledRed: 'z1-led-red',
  ledRedGlow: 'z1-led-red-glow',
  ledGreen: 'z1-led-green',
  ledGreenGlow: 'z1-led-green-glow',
  rgb: 'z1-rgb',
  rgbGlow: 'z1-rgb-glow',
  // 7 segment (a, b, c, d, e, f, g, dp)
  segments: ['z1-seg-a', 'z1-seg-b', 'z1-seg-c', 'z1-seg-d', 'z1-seg-e', 'z1-seg-f', 'z1-seg-g', 'z1-seg-dp'],
  // buzzer
  buzzerWaves: 'z1-buzzer-waves',
  buzzerFreq: 'z1-buzzer-freq',
  // motor
  motorRotor: 'z1-motor-rotor',
  motorLabel: 'z1-motor-label',
  // plug-in modules (the module cell and its right-edge header both toggle "plugged")
  servo: 'z1-servo',
  servoHeader: 'z1-servo-header',
  servoModule: 'z1-servo-module',
  servoHorn: 'z1-servo-horn',
  servoAngle: 'z1-servo-angle',
  servoStatus: 'z1-servo-status',
  ultrasonic: 'z1-ultrasonic',
  ultrasonicHeader: 'z1-ultrasonic-header',
  ultrasonicModule: 'z1-ultrasonic-module',
  ultrasonicPing: 'z1-ultrasonic-ping',
  ultrasonicDistance: 'z1-ultrasonic-distance',
  ultrasonicObstacle: 'z1-ultrasonic-obstacle',
  ultrasonicStatus: 'z1-ultrasonic-status',
  dht: 'z1-dht',
  dhtHeader: 'z1-dht-header',
  dhtModule: 'z1-dht-module',
  dhtTemp: 'z1-dht-temp',
  dhtHum: 'z1-dht-hum',
  dhtStatus: 'z1-dht-status',
  // potentiometer / LDR
  pot: 'z1-pot',
  potKnob: 'z1-pot-knob',
  potLdrSwitch: 'z1-potldr-switch',
  potLdrKnob: 'z1-potldr-knob',
  potLdrLabelPot: 'z1-potldr-label-pot',
  potLdrLabelLdr: 'z1-potldr-label-ldr',
  potLdrValue: 'z1-potldr-value',
  ldrRing: 'z1-ldr-ring',
  // buttons
  buttonA: 'z1-button-a',
  buttonACap: 'z1-button-a-cap',
  buttonB: 'z1-button-b',
  buttonBCap: 'z1-button-b-cap',
  // LCD
  lcdGlass: 'z1-lcd-glass',
  lcdCells: 'z1-lcd-cells',
  lcdCursor: 'z1-lcd-cursor',
  lcdBlink: 'z1-lcd-blink',
  backlightSwitch: 'z1-backlight-switch',
  backlightKnob: 'z1-backlight-knob',
} as const;

/** Id of the `<text>` element showing LCD cell (row, col). */
export function lcdCellId(row: number, col: number): string {
  return `z1-lcd-cell-${row}-${col}`;
}

/** Id of the `<path>` element that draws a custom 5x8 glyph in LCD cell (row, col). */
export function lcdGlyphId(row: number, col: number): string {
  return `z1-lcd-glyph-${row}-${col}`;
}

/** Geometry the view needs to animate interactive parts (kept next to the drawing). */
export const BOARD_GEOMETRY = {
  potCenter: { x: 480, y: 290 },
  servoShaft: { x: 508, y: 168 },
  motorHub: { x: 955, y: 172 },
  /** Obstacle marker travel on the ultrasonic distance bar. */
  ultrasonicBar: { x0: 612, x1: 767 },
  /** Knob x positions of the two slide switches. */
  potLdrKnobX: { pot: 492, ldr: 512 },
  backlightKnobX: { on: 374, off: 354 },
} as const;

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

const C = {
  pad: '#d9b64a',
  plastic: '#2b2d34',
  ic: '#26282e',
  icText: '#d5d9e0',
  metal: '#cdd2da',
  lcdPcb: '#2f8250',
  lcdBezel: '#1d1f24',
  lcdGlassOff: '#7c8a6c',
  lcdInk: '#1b3d1a',
  segBg: '#241013',
  red: '#ff3b30',
  green: '#34c759',
  amber: '#fbbf24',
  blue: '#2f6bf0',
  blueDark: '#1e3a8a',
  white: '#f4f6f9',
  terminal: '#22b257',
  hole: '#17112a',
} as const;

/** `hex` with its brightness multiplied by `k`. */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => Math.min(255, Math.round(((n >> shift) & 255) * k));
  return `#${[16, 8, 0].map((shift) => channel(shift).toString(16).padStart(2, '0')).join('')}`;
}

// ---------------------------------------------------------------------------
// Markup helpers
// ---------------------------------------------------------------------------

type Attrs = Record<string, string | number | undefined>;

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmt(v: string | number): string {
  return typeof v === 'number' ? String(Math.round(v * 100) / 100) : v;
}

function el(tag: string, attrs: Attrs = {}, children = ''): string {
  let out = '<' + tag;
  for (const key of Object.keys(attrs)) {
    const v = attrs[key];
    if (v !== undefined) out += ` ${key}="${esc(fmt(v))}"`;
  }
  return `${out}>${children}</${tag}>`;
}

const rect = (x: number, y: number, w: number, h: number, a: Attrs = {}): string =>
  el('rect', { x, y, width: w, height: h, ...a });
const circle = (cx: number, cy: number, r: number, a: Attrs = {}): string => el('circle', { cx, cy, r, ...a });
const line = (x1: number, y1: number, x2: number, y2: number, a: Attrs = {}): string =>
  el('line', { x1, y1, x2, y2, ...a });
const path = (d: string, a: Attrs = {}): string => el('path', { d, ...a });
const text = (x: number, y: number, content: string, a: Attrs = {}): string =>
  el('text', { x, y, class: 'z1-label', ...a }, esc(content));
const g = (a: Attrs, ...children: string[]): string => el('g', a, children.join(''));
const title = (s: string): string => el('title', {}, esc(s));

/** Attributes that make a group reachable with the keyboard and announced by screen readers. */
function interactive(role: 'button' | 'switch' | 'slider', label: string): Attrs {
  return { class: 'z1-click', role, tabindex: 0, 'aria-label': label };
}

/** An invisible rectangle that still receives pointer events (enlarges a group's hit area). */
const hitArea = (x: number, y: number, w: number, h: number): string =>
  rect(x, y, w, h, { rx: 4, fill: '#000', 'fill-opacity': 0 });

/** White silkscreen box with a bold label top-left and an optional pin note top-right. */
function silkBox(x: number, y: number, w: number, h: number, label: string, pinNote = ''): string {
  return (
    rect(x, y, w, h, { rx: 7, class: 'z1-silk' }) +
    (label ? text(x + 8, y + 15, label, { 'font-size': 10, 'font-weight': 700 }) : '') +
    (pinNote ? text(x + w - 8, y + 15, pinNote, { 'font-size': 8, 'text-anchor': 'end', 'fill-opacity': 0.9 }) : '')
  );
}

// ---------------------------------------------------------------------------
// Relief: sheets, slices and faces
// ---------------------------------------------------------------------------

/** Distance between two sheets, in board units (2 px on a school laptop: close enough for the sides to look solid). */
const LEVEL = 3;

/** Markup on the sheet number `z` above the PCB. */
interface Sheet {
  z: number;
  markup: string;
  /** Part of the side of a body: the flat view leaves it out. */
  slice?: boolean;
}

/** A rectangle of the board: x, y, width, height. */
type Area = readonly [number, number, number, number];

/** The sheets above one area of the board. What is drawn beyond the area still shows; it only makes the sheet larger. */
interface Pile {
  area: Area;
  sheets: Sheet[];
}

/** A part of the board, or several together. */
interface Part {
  /** Printed on (or lying flat on) the PCB. */
  flat: string;
  /** What stands on the PCB. */
  raised?: Pile[];
  /** Its shadow on the PCB (blurred with all the others). */
  shadow?: string;
}

const pile = (area: Area, ...sheets: Sheet[]): Pile => ({ area, sheets });

/** What is seen from above of a body, on the sheet at its top. */
const face = (z: number, ...markup: string[]): Sheet => ({ z, markup: markup.join('') });

/** The sheets above `z0` (where the body starts) and below `z1` (its face), each with the body's outline; darker by the PCB. */
function slices(z0: number, z1: number, outline: (light: number) => string): Sheet[] {
  const out: Sheet[] = [];
  for (let z = z0 + 1; z < z1; z++) out.push({ z, markup: outline(Math.min(1, 0.68 + z * 0.09)), slice: true });
  return out;
}

/** The sides of a box; the front one (towards the reader) catches more light than the others. */
function boxSides(x: number, y: number, w: number, h: number, z0: number, z1: number, color: string, rx = 2): Sheet[] {
  return slices(
    z0,
    z1,
    (light) =>
      rect(x, y, w, h, { rx, fill: shade(color, 0.5 * light) }) +
      rect(x + rx / 2, y + h - 4, w - rx, 4, { rx: 1, fill: shade(color, 0.78 * light) }),
  );
}

/** The side of a cylinder; `gradient` runs from left to right around it. */
function tubeSides(cx: number, cy: number, r: number, z0: number, z1: number, gradient: string): Sheet[] {
  return slices(
    z0,
    z1,
    (light) =>
      circle(cx, cy, r, { fill: `url(#${gradient})` }) +
      (light < 1 ? circle(cx, cy, r, { fill: '#000', 'fill-opacity': 1 - light }) : ''),
  );
}

/** Sheets of a module that can be unplugged: style.css hides them while `data-<name>="off"`. */
const pluggedIn = (name: string, sheets: Sheet[]): Sheet[] =>
  sheets.map((s) => ({ ...s, markup: g({ 'data-plug': name }, s.markup) }));

/** Raised markup that takes the pointer for the control `id` of the PCB sheet (same clicks, same tooltip); a screen reader has that one. */
const hitFor = (id: string, tip: string, ...shapes: string[]): string =>
  g({ class: 'z1-hit', 'data-for': id, 'aria-hidden': 'true' }, title(tip), ...shapes);

/** A part that is only a `hitFor` above a switch, on the sheet of its knob. */
const hitAbove = (z: number, id: string, tip: string, area: Area): Part => ({
  flat: '',
  raised: [pile(area, face(z, hitFor(id, tip, hitArea(...area))))],
});

/** How far the shadow of something `z` sheets high falls. */
const shadowShift = (z: number): { dx: number; dy: number } => ({ dx: z * 1.1, dy: z * 1.3 });
function boxShadow(x: number, y: number, w: number, h: number, z: number): string {
  const { dx, dy } = shadowShift(z);
  return rect(x - 1, y - 1, w + dx + 2, h + dy + 2, { rx: 5 });
}
function tubeShadow(cx: number, cy: number, r: number, z: number): string {
  const { dx, dy } = shadowShift(z);
  return line(cx, cy, cx + dx, cy + dy, { stroke: '#000', 'stroke-width': 2 * r + 2, 'stroke-linecap': 'round' });
}

const join = (parts: Part[]): Required<Part> => ({
  flat: parts.map((p) => p.flat).join(''),
  raised: parts.flatMap((p) => p.raised ?? []),
  shadow: parts.map((p) => p.shadow ?? '').join(''),
});

/** Small parts next to each other, on the same sheets. */
function together(area: Area, parts: Part[]): Part {
  const all = join(parts);
  return { ...all, raised: [pile(area, ...all.raised.flatMap((p) => p.sheets))] };
}

// ---------------------------------------------------------------------------
// Small parts used in several places
// ---------------------------------------------------------------------------

/** A female header strip (UNO style): a black bar with a row of holes and a label below. */
function pinStrip(x: number, y: number, n: number, label: string): Part {
  const pitch = 12;
  const w = n * pitch + 4;
  const z = 5;
  const holes: string[] = [];
  for (let i = 0; i < n; i++) {
    holes.push(rect(x + 5 + i * pitch, y + 2, 6, 6, { rx: 1, fill: '#0b0c0f' }), circle(x + 8 + i * pitch, y + 5, 1.6, { fill: C.pad }));
  }
  return {
    flat: text(x + w / 2, y + 18.5, label, { 'font-size': 7, 'text-anchor': 'middle', 'fill-opacity': 0.85 }),
    raised: [
      pile(
        [x, y, w, 10],
        ...boxSides(x, y, w, 10, 0, z, C.plastic, 1),
        face(z, rect(x, y, w, 10, { rx: 1, fill: '#33363e', stroke: '#4a4e59', 'stroke-width': 0.6 }), ...holes),
      ),
    ],
    shadow: boxShadow(x, y, w, 10, z),
  };
}

/** A DIP integrated circuit with `pinsPerSide` pins on the top and bottom edges. */
function dip(x: number, y: number, w: number, h: number, pinsPerSide: number, label: string, sub = ''): Part {
  const z = 5;
  const pitch = (w - 12) / (pinsPerSide - 1);
  const legs = (fill: string): string => {
    const d: string[] = [];
    for (let i = 0; i < pinsPerSide; i++) {
      const px = fmt(x + 6 + i * pitch - 2);
      d.push(`M${px},${y - 6}h4v7h-4z`, `M${px},${y + h - 1}h4v7h-4z`);
    }
    return path(d.join(''), { fill });
  };
  const mid = x + w / 2;
  return {
    flat: '',
    raised: [
      pile(
        [x, y - 6, w, h + 12],
        ...slices(0, 2, (light) => legs(shade(C.metal, 0.62 * light))),
        face(2, legs('#dfe3e9')),
        ...boxSides(x, y, w, h, 1, z, C.ic),
        face(
          z,
          rect(x, y, w, h, { rx: 2, fill: 'url(#z1-ic-top)', stroke: '#4b4f59', 'stroke-width': 0.7 }),
          path(`M${x},${y + h / 2 - 5}a5,5 0 0 1 0,10z`, { fill: '#0c0d10' }), // notch
          circle(x + 9, y + h - 6, 2, { fill: '#8b919d' }), // pin 1 mark
          text(mid, y + h / 2 + (sub ? 0 : 3.5), label, { 'font-size': 10, 'text-anchor': 'middle', fill: C.icText }),
          sub ? text(mid, y + h / 2 + 11, sub, { 'font-size': 7, 'text-anchor': 'middle', fill: C.icText }) : '',
        ),
      ),
    ],
    shadow: boxShadow(x, y - 4, w, h + 8, z),
  };
}

/** An electrolytic capacitor standing up: a sleeve with a grey stripe and an aluminium top with its cross. */
function capacitor(cx: number, cy: number, r: number, z: number): Part {
  return {
    flat: '',
    raised: [
      pile(
        [cx - r, cy - r, 2 * r, 2 * r],
        ...tubeSides(cx, cy, r, 0, z, 'z1-tube-dark'),
        face(
          z,
          circle(cx, cy, r, { fill: '#30343d', stroke: '#4b505c', 'stroke-width': 0.6 }),
          path(`M${cx - r},${cy}a${r},${r} 0 0 1 ${fmt(r * 0.36)},${fmt(-r * 0.76)}v${fmt(r * 1.52)}a${r},${r} 0 0 1 ${fmt(-r * 0.36)},${fmt(-r * 0.76)}z`, { fill: '#aab1bd' }),
          circle(cx, cy, r * 0.74, { fill: 'url(#z1-metal-top)' }),
          path(`M${fmt(cx - r * 0.45)},${cy}H${fmt(cx + r * 0.45)}M${cx},${fmt(cy - r * 0.45)}V${fmt(cy + r * 0.45)}`, { stroke: '#8d94a1', 'stroke-width': 0.9 }),
        ),
      ),
    ],
    shadow: tubeShadow(cx, cy, r, z),
  };
}

/**
 * The light of an LED: a halo that fades out (mask `z1-halo`) and a white core. Its colour is the group's `fill`,
 * its strength the group's `opacity`, both set by the view.
 */
const halo = (id: string, cx: number, cy: number, r: number, color: string, core: number): string =>
  g(
    { id, fill: color, opacity: 0 },
    circle(cx, cy, r, { mask: 'url(#z1-halo)' }),
    circle(cx, cy, core, { fill: '#fff', 'fill-opacity': 0.85, mask: 'url(#z1-halo)' }),
  );

/** A tiny rectangular indicator LED (TX / RX / L / ON) with its glow element. */
function indicatorLed(id: string, glowId: string, x: number, y: number, color: string, label: string): Part {
  return {
    flat: text(x + 15, y + 6.4, label, { 'font-size': 8, 'font-weight': 700 }),
    raised: [
      pile(
        [x - 2, y - 1, 14, 8],
        face(
          1,
          rect(x - 1.5, y - 0.5, 13, 7, { rx: 1, fill: '#e7ebf0' }),
          rect(x, y, 10, 6, { id, rx: 1, fill: color, opacity: 0.22, stroke: '#000', 'stroke-opacity': 0.4 }),
        ),
        face(2, halo(glowId, x + 5, y + 3, 17, color, 6)),
      ),
    ],
  };
}

/** A slide switch body with a movable knob. The knob's sides carry `data-with`, so they move with it. */
function slideSwitch(x: number, y: number, knobId: string, knobX: number): Part {
  const body = 2;
  const top = 4;
  return {
    flat: '',
    raised: [
      pile(
        [x, y, 40, 14],
        ...boxSides(x, y, 40, 14, 0, body, C.plastic, 2),
        face(
          body,
          rect(x, y, 40, 14, { rx: 2, fill: '#9aa2b0', stroke: '#c8cdd6', 'stroke-width': 0.6 }),
          rect(x + 1.5, y + 1.5, 37, 11, { rx: 1.5, fill: '#14151a' }),
        ),
        ...slices(body, top, (light) => rect(knobX, y + 2, 16, 10, { 'data-with': knobId, rx: 1.5, fill: shade('#e2e5ea', 0.62 * light) })),
        face(
          top,
          rect(knobX, y + 2, 16, 10, { id: knobId, rx: 1.5, fill: 'url(#z1-knob-light)', stroke: '#7b8290', 'stroke-width': 0.6 }),
        ),
      ),
    ],
    shadow: boxShadow(x, y, 40, 14, body),
  };
}

/** A 7-segment horizontal bar polygon centred on (cx, cy). */
function hSeg(cx: number, cy: number, len: number, t: number): string {
  const h = len / 2;
  const k = t / 2;
  return `${cx - h},${cy} ${cx - h + k},${cy - k} ${cx + h - k},${cy - k} ${cx + h},${cy} ${cx + h - k},${cy + k} ${cx - h + k},${cy + k}`;
}

/** A 7-segment vertical bar polygon centred on (cx, cy). */
function vSeg(cx: number, cy: number, len: number, t: number): string {
  const h = len / 2;
  const k = t / 2;
  return `${cx},${cy - h} ${cx + k},${cy - h + k} ${cx + k},${cy + h - k} ${cx},${cy + h} ${cx - k},${cy + h - k} ${cx - k},${cy - h + k}`;
}

/** Corner mounting hole with a copper ring. */
function mountingHole(cx: number, cy: number): string {
  return circle(cx, cy, 8.5, { fill: C.pad }) + circle(cx, cy, 5, { fill: C.hole });
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

function defs(): string {
  const stop = (offset: number, color: string, opacity?: number): string =>
    el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity });
  const across = (id: string, ...stops: string[]): string =>
    el('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 0 }, stops.join(''));
  const down = (id: string, ...stops: string[]): string =>
    el('linearGradient', { id, x1: 0, y1: 0, x2: 0.35, y2: 1 }, stops.join(''));
  const round = (id: string, ...stops: string[]): string =>
    el('radialGradient', { id, cx: 0.36, cy: 0.3, r: 0.85 }, stops.join(''));
  return el(
    'defs',
    {},
    [
      el('linearGradient', { id: 'z1-pcb', x1: 0, y1: 0, x2: 1, y2: 1 }, stop(0, '#6a3fb8') + stop(0.5, '#51309a') + stop(1, '#3c2076')),
      // Faces, lit from the top left.
      round('z1-knob-top', stop(0, '#66728a'), stop(0.55, '#2c3547'), stop(1, '#151b27')),
      round('z1-cap', stop(0, '#ffffff'), stop(0.6, '#d7dbe3'), stop(1, '#9aa2b1')),
      round('z1-cap-pressed', stop(0, '#cfd5e0'), stop(1, '#7d8697')),
      round('z1-buzzer', stop(0, '#565961'), stop(0.6, '#26282d'), stop(1, '#0c0d0f')),
      round('z1-metal-top', stop(0, '#ffffff'), stop(0.55, '#d3d8e0'), stop(1, '#a0a8b6')),
      round('z1-ldr-top', stop(0, '#ffe7c9'), stop(1, '#e8b27c')),
      down('z1-ic-top', stop(0, '#3d4049'), stop(0.5, '#2a2c33'), stop(1, '#1f2126')),
      down('z1-plate', stop(0, '#f3f5f8'), stop(0.45, '#c5cbd5'), stop(0.55, '#d9dde4'), stop(1, '#a3abb9')),
      down('z1-knob-light', stop(0, '#ffffff'), stop(1, '#b4bbc8')),
      down('z1-lcd-pcb', stop(0, '#2f8452'), stop(1, '#256c47')),
      down('z1-servo-top', stop(0, '#4c82f7'), stop(1, '#2254d0')),
      down('z1-sonic-top', stop(0, '#2f63d8'), stop(1, '#1b3f9e')),
      down('z1-gloss', stop(0, '#ffffff', 0.34), stop(0.42, '#ffffff', 0.08), stop(0.43, '#ffffff', 0), stop(1, '#ffffff', 0)),
      // Sides of cylinders, from left to right.
      across('z1-tube-metal', stop(0, '#525a69'), stop(0.24, '#c9ced7'), stop(0.42, '#f5f7fa'), stop(0.72, '#9097a5'), stop(1, '#434a58')),
      across('z1-tube-dark', stop(0, '#08090b'), stop(0.3, '#4b4f5a'), stop(0.42, '#5d626f'), stop(0.75, '#1b1d22'), stop(1, '#050607')),
      across('z1-tube-knob', stop(0, '#0a0f1a'), stop(0.3, '#4a5872'), stop(0.44, '#66769a'), stop(0.76, '#1b2434'), stop(1, '#070b13')),
      across('z1-tube-cap', stop(0, '#5d6575'), stop(0.28, '#dfe3ea'), stop(0.44, '#ffffff'), stop(0.76, '#a0a8b6'), stop(1, '#515969')),
      across('z1-tube-ldr', stop(0, '#7a4e24'), stop(0.4, '#eebf8f'), stop(1, '#6d421b')),
      across('z1-tube-white', stop(0, '#7f8797'), stop(0.4, '#ffffff'), stop(1, '#737b8b')),
      // The light of an LED: strong in the middle, gone at the rim.
      el('radialGradient', { id: 'z1-halo-fade' }, stop(0, '#fff') + stop(0.16, '#fff', 0.72) + stop(0.42, '#fff', 0.26) + stop(0.72, '#fff', 0.07) + stop(1, '#fff', 0)),
      el('mask', { id: 'z1-halo', maskContentUnits: 'objectBoundingBox' }, circle(0.5, 0.5, 0.5, { fill: 'url(#z1-halo-fade)' })),
      el('filter', { id: 'z1-soft', x: '-5%', y: '-5%', width: '110%', height: '110%' }, el('feGaussianBlur', { stdDeviation: 3.2 })),
    ].join(''),
  );
}

function pcb(): Part {
  // Copper tracks under the solder mask: from the UNO to the modules. Decoration only.
  const tracks: string[] = [];
  for (let i = 0; i < 6; i++) {
    const x = 423.5 + i * 2.6;
    tracks.push(`M${404 - i * 12},38v${8 + i * 3}l${4 + i},${4 + i}H${fmt(x - 6)}l6,6V${fmt(330 + i * 1.6)}l6,6H${fmt(700 + i * 34)}l5,5v8`);
  }
  for (let i = 0; i < 4; i++) tracks.push(`M${342 + i * 12},230v${6 + i * 2.5}l-6,6H${fmt(290 - i * 40)}l-6,6v${fmt(22 - i * 2.5)}`);
  for (let i = 0; i < 5; i++) tracks.push(`M${fmt(436.5)},${fmt(207.4 + i * 0.9)}H${fmt(560 + i * 82)}l3,3v6`);
  const via = [
    [470, 338], [560, 338], [640, 338], [743, 338], [861, 338], [520, 209], [690, 209], [850, 209], [430, 60], [430, 140], [426, 250],
  ];
  return {
    flat:
      rect(3, 3, 994, 494, { rx: 20, fill: 'url(#z1-pcb)', stroke: '#8d63d8', 'stroke-width': 1.4 }) +
      path(tracks.join(''), { fill: 'none', stroke: '#a583ee', 'stroke-width': 1.1, 'stroke-opacity': 0.3 }) +
      g({ 'fill-opacity': 0.55 }, ...via.map(([x, y]) => circle(x, y, 1.9, { fill: C.pad }))) +
      mountingHole(22, 22) +
      mountingHole(978, 22) +
      mountingHole(22, 478) +
      mountingHole(978, 478),
  };
}

function unoSection(): Part {
  const usb = 8;
  const jack = 7;
  const parts = join([
    pinStrip(176, 28, 18, 'DIGITAL (PWM ~)'),
    together([176, 213, 230, 10], [pinStrip(176, 213, 8, 'POWER'), pinStrip(330, 213, 6, 'ANALOG IN')]),
    // USB-B jack
    {
      flat: text(65, 112, 'USB', { 'font-size': 8, 'text-anchor': 'middle' }),
      raised: [
        pile(
          [44, 58, 42, 42],
          ...boxSides(44, 58, 42, 42, 0, usb, C.metal, 1),
          face(
            usb,
            rect(44, 58, 42, 42, { rx: 1.5, fill: 'url(#z1-plate)', stroke: '#eef1f5', 'stroke-width': 0.7 }),
            path('M50,66h9M50,92h9M44,79h42', { stroke: '#8b93a1', 'stroke-width': 1 }),
            rect(68, 65, 11, 3.4, { rx: 1, fill: '#6e7686' }),
            rect(68, 89.6, 11, 3.4, { rx: 1, fill: '#6e7686' }),
          ),
        ),
      ],
      shadow: boxShadow(44, 58, 42, 42, usb),
    },
    // reset button, crystal, USB-serial chip
    {
      flat:
        text(109, 84, 'RESET', { 'font-size': 7.5, 'text-anchor': 'middle' }) +
        text(142, 80, '16 MHz', { 'font-size': 7, 'text-anchor': 'middle' }),
      raised: [
        pile(
          [92, 54, 64, 62],
          ...boxSides(100, 54, 18, 18, 0, 2, C.metal, 1),
          face(2, rect(100, 54, 18, 18, { rx: 1.5, fill: 'url(#z1-plate)' })),
          ...tubeSides(109, 63, 5, 2, 4, 'z1-tube-dark'),
          face(4, circle(109, 63, 5, { fill: '#d64550', stroke: '#f0a0a6', 'stroke-width': 0.6 })),
          ...slices(0, 3, (light) => rect(128, 56, 28, 12, { rx: 6, fill: shade(C.metal, 0.6 * light) })),
          face(3, rect(128, 56, 28, 12, { rx: 6, fill: 'url(#z1-plate)', stroke: '#eef1f5', 'stroke-width': 0.6 })),
          face(1, path('M94,94h3v22h-3zM100,94h3v22h-3zM106,94h3v22h-3zM112,94h3v22h-3z', { fill: C.metal })),
          face(2, rect(92, 96, 26, 18, { rx: 1, fill: 'url(#z1-ic-top)' }), text(105, 107.5, 'CH340', { 'font-size': 7, 'text-anchor': 'middle', fill: C.icText })),
        ),
      ],
      shadow: boxShadow(100, 54, 18, 18, 3) + boxShadow(128, 56, 28, 12, 3) + boxShadow(92, 96, 26, 18, 2),
    },
    together(
      [120, 86, 28, 56],
      [
        indicatorLed(BOARD_IDS.ledL, BOARD_IDS.ledLGlow, 128, 96, C.amber, 'L'),
        indicatorLed(BOARD_IDS.ledTx, BOARD_IDS.ledTxGlow, 128, 110, C.amber, 'TX'),
        indicatorLed(BOARD_IDS.ledRx, BOARD_IDS.ledRxGlow, 128, 124, C.amber, 'RX'),
      ],
    ),
    // microcontroller
    dip(162, 100, 134, 46, 14, 'ATmega328P', '-PU'),
    // ICSP header
    {
      flat: text(315, 137, 'ICSP', { 'font-size': 7, 'text-anchor': 'middle' }),
      raised: [pile([304, 94, 22, 32], ...pinHeader(304, 94, 22, 32, [310, 320].flatMap((x) => [100, 110, 120].map((y) => [x, y] as const))))],
      shadow: boxShadow(304, 94, 22, 32, 3),
    },
    // ON/OFF switch + ON LED
    {
      flat:
        text(247, 184, 'OFF', { 'font-size': 7, 'text-anchor': 'start' }) +
        text(289, 184, 'ON', { 'font-size': 7, 'text-anchor': 'end' }),
    },
    slideSwitch(248, 158, 'z1-power-knob', 270),
    indicatorLed(BOARD_IDS.ledOn, BOARD_IDS.ledOnGlow, 258, 192, C.green, 'ON'),
    // power sub-section: DC jack, bulk capacitor, regulator
    together(
      [306, 162, 102, 38],
      [
        {
          flat:
            rect(300, 146, 114, 60, { rx: 4, class: 'z1-silk' }) +
            text(306, 157, '9V DC IN', { 'font-size': 7.5, 'font-weight': 700 }) +
            text(397, 202, '5V', { 'font-size': 7, 'text-anchor': 'middle' }),
          raised: [
            pile(
              [306, 162, 102, 38],
              ...boxSides(306, 170, 38, 30, 0, jack, C.plastic),
              face(
                jack,
                rect(306, 170, 38, 30, { rx: 2, fill: 'url(#z1-ic-top)', stroke: '#4b4f59', 'stroke-width': 0.7 }),
                rect(311, 175, 28, 20, { rx: 9, fill: '#17181c' }),
                circle(325, 185, 2.4, { fill: C.metal }),
              ),
              face(1, rect(386, 162, 22, 8, { rx: 1, fill: 'url(#z1-plate)' })),
              ...boxSides(386, 167, 22, 24, 0, 3, C.ic, 1),
              face(3, rect(386, 167, 22, 24, { rx: 1, fill: 'url(#z1-ic-top)', stroke: '#4b4f59', 'stroke-width': 0.6 })),
            ),
          ],
          shadow: boxShadow(306, 170, 38, 30, jack) + boxShadow(386, 163, 22, 28, 3),
        },
        capacitor(365, 184, 13, 8),
      ],
    ),
  ]);
  return {
    ...parts,
    flat: g(
      { class: 'z1-uno' },
      title('Arduino UNO (ATmega328P)'),
      rect(40, 24, 380, 212, { rx: 10, class: 'z1-silk' }),
      text(52, 41, 'ARDUINO UNO', { 'font-size': 10, 'font-weight': 700, 'letter-spacing': 1.5 }),
      parts.flat,
      // Tooltips of the LEDs (the LEDs themselves are above this sheet).
      g({}, title('Built-in LED L — D13 · TX/RX — Serial Monitor (D0/D1)'), hitArea(124, 92, 36, 44)),
      g({}, title('Power LED — lit while a sketch is running'), hitArea(254, 187, 36, 16)),
    ),
  };
}

/** A male pin header: a low black base with gold pins. */
function pinHeader(x: number, y: number, w: number, h: number, pins: (readonly [number, number])[]): Sheet[] {
  const squares = (size: number, fill: string): string =>
    path(pins.map(([px, py]) => `M${px - size / 2},${py - size / 2}h${size}v${size}h${-size}z`).join(''), { fill });
  return [
    ...boxSides(x, y, w, h, 0, 2, C.plastic, 1),
    face(2, rect(x, y, w, h, { rx: 1, fill: '#33363e', stroke: '#4a4e59', 'stroke-width': 0.6 }), squares(4.4, C.pad)),
    ...slices(2, 5, () => squares(3.4, '#a98320')),
    face(5, squares(3.4, '#f6dc83')),
  ];
}

function lcdControls(): Part {
  const tip = 'Backlight switch — turns the LCD backlight on/off (works together with lcd.backlight())';
  return {
    ...together(
      [300, 240, 92, 18],
      [
        // contrast trimmer
        {
          flat: '',
          raised: [
            pile(
              [300, 240, 18, 18],
              ...boxSides(300, 240, 18, 18, 0, 3, C.blue, 1),
              face(
                3,
                rect(300, 240, 18, 18, { rx: 1.5, fill: 'url(#z1-servo-top)', stroke: '#8fb2ff', 'stroke-width': 0.6 }),
                circle(309, 249, 5.6, { fill: 'url(#z1-metal-top)', stroke: '#1c46a8', 'stroke-width': 0.8 }),
                path('M305,249h8M309,245v8', { stroke: '#4b5563', 'stroke-width': 1.5 }),
              ),
            ),
          ],
          shadow: boxShadow(300, 240, 18, 18, 3),
        },
        slideSwitch(352, 242, BOARD_IDS.backlightKnob, BOARD_GEOMETRY.backlightKnobX.on),
        hitAbove(4, BOARD_IDS.backlightSwitch, tip, [350, 239, 44, 20]),
      ],
    ),
    flat:
      text(309, 267.5, 'LCD CONTRAST', { 'font-size': 7, 'text-anchor': 'middle' }) +
      g(
        { id: BOARD_IDS.backlightSwitch, ...interactive('switch', 'LCD backlight switch'), 'aria-checked': 'true' },
        title(tip),
        hitArea(336, 237, 72, 34),
        text(349, 252, 'OFF', { 'font-size': 7.5, 'text-anchor': 'end' }),
        text(395, 252, 'ON', { 'font-size': 7.5 }),
        text(372, 267.5, 'Backlight', { 'font-size': 8, 'text-anchor': 'middle', 'font-weight': 700 }),
      ),
  };
}

/** The LCD module stands on its header: a green PCB, a black metal frame and the glass a little below the frame's edge. */
function lcdSection(): Part {
  const { x0, rowY, pitch, cellW, cellH, cols, rows, baseline, fontSize } = LCD_GEOMETRY;
  const pcbTop = 4;
  const glassTop = 5;
  const frameTop = 7;
  const pads: string[] = [];
  for (let i = 0; i < 16; i++) pads.push(circle(67.5 + i * 15, 281.6, 2.6, { fill: C.pad }), circle(67.5 + i * 15, 281.6, 1.2, { fill: '#f7e6a9' }));
  const cells: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push(
        text(x0 + c * pitch + cellW / 2, rowY[r] + baseline, '', {
          id: lcdCellId(r, c),
          class: 'z1-lcd-text',
          'font-size': fontSize,
          'text-anchor': 'middle',
        }),
      );
      cells.push(path('', { id: lcdGlyphId(r, c), class: 'z1-lcd-glyph', visibility: 'hidden' }));
    }
  }
  const corners = [
    [30, 286],
    [410, 286],
    [30, 456],
    [410, 456],
  ];
  const holes = corners.map(([x, y]) => circle(x, y, 5, { fill: C.pad }) + circle(x, y, 2.8, { fill: '#123020' }));
  /** The frame around the glass, with the opening cut out. */
  const frame = (fill: string, a: Attrs = {}): string =>
    path('M48,294H392a4,4 0 0 1 4,4V432a4,4 0 0 1 -4,4H48a-4,-4 0 0 1 -4,-4V298a4,4 0 0 1 4,-4zM52,304V426H388V304z', { fill, 'fill-rule': 'evenodd', ...a });
  return {
    flat: g({ class: 'z1-lcd' }, title('LCD 16x2 (I2C 0x27) — SDA A4, SCL A5'), rect(20, 276, 400, 190, { rx: 6, fill: '#2a1652' })),
    shadow: boxShadow(20, 276, 400, 190, 6),
    raised: [
      pile(
        [20, 276, 400, 190],
        ...slices(0, pcbTop - 1, (light) => rect(60, 279, 240, 9, { fill: shade(C.plastic, light) }) + corners.map(([x, y]) => circle(x, y, 5, { fill: shade(C.metal, 0.7 * light) })).join('')),
        ...boxSides(20, 276, 400, 190, pcbTop - 2, pcbTop, C.lcdPcb, 6),
        face(
          pcbTop,
          rect(20, 276, 400, 190, { rx: 6, fill: 'url(#z1-lcd-pcb)', stroke: '#6fc993', 'stroke-width': 0.8 }),
          ...holes,
          pads.join(''),
          text(352, 286, 'I2C 0x27', { 'font-size': 8, 'text-anchor': 'middle' }),
          text(220, 456, 'LCD 16x2 · SDA A4 · SCL A5', { 'font-size': 9, 'text-anchor': 'middle', 'fill-opacity': 0.95 }),
        ),
        face(
          glassTop,
          frame('#101115'),
          rect(52, 304, 336, 122, { id: BOARD_IDS.lcdGlass, rx: 2, fill: C.lcdGlassOff }),
          g({ id: BOARD_IDS.lcdCells }, ...cells),
          rect(x0, rowY[0] + cellH - 3, cellW, 3, { id: BOARD_IDS.lcdCursor, fill: C.lcdInk, visibility: 'hidden' }),
          rect(x0, rowY[0], cellW, cellH, { id: BOARD_IDS.lcdBlink, fill: C.lcdInk, opacity: 0.8, visibility: 'hidden' }),
          // the frame's shadow on the glass, and the reflection
          path('M52,304H388V310H58V426H52z', { fill: '#000', 'fill-opacity': 0.22 }),
          rect(52, 304, 336, 122, { rx: 2, fill: 'url(#z1-gloss)' }),
        ),
        ...slices(glassTop, frameTop, () => frame('#0d0e11')),
        face(frameTop, frame('#26282e', { stroke: '#555a66', 'stroke-width': 0.8 })),
      ),
    ],
  };
}

function logo(): Part {
  const stroke = { fill: 'none', stroke: '#fff', 'stroke-width': 2 };
  return {
    flat: g(
      { class: 'z1-logo' },
      text(556, 68, 'ZERO1', { 'font-size': 50, 'font-weight': 800, 'letter-spacing': 3 }),
      text(557, 92, 'THE BOARD FOR INSPIRATION', { 'font-size': 10.5, 'font-weight': 600, 'letter-spacing': 3 }),
      text(750, 36, 'ICT & ROBOTICS FOR', { 'font-size': 10, 'font-weight': 700, 'letter-spacing': 0.6 }),
      text(750, 48.5, 'STEAM EDUCATION', { 'font-size': 10, 'font-weight': 700, 'letter-spacing': 0.6 }),
      text(750, 63, 'Shaping Tomorrow with IoT, AI & ML', { 'font-size': 9, 'font-style': 'italic' }),
      text(750, 76, 'zero1.education', { 'font-size': 9, 'fill-opacity': 0.9 }),
      // light bulb
      circle(953, 56, 12, stroke),
      path('M946.5,65 q6.5,-4 13,0', stroke),
      rect(947.5, 69, 11, 8, { rx: 2, fill: '#fff' }),
      line(953, 35, 953, 39.5, stroke),
      line(934, 42, 938, 46, stroke),
      line(972, 42, 968, 46, stroke),
    ),
  };
}

// --- external parts row (what plugs into the right-edge headers / MOTOR terminal) ---

/** Top edge and height of the external parts row. */
const PARTS_ROW = { y: 108, h: 98 } as const;

/** Italic "plugged / unplugged" note next to a cell label. */
function statusText(id: string, x: number): string {
  return text(x, PARTS_ROW.y + 15, 'plugged', { id, 'font-size': 8, 'font-style': 'italic', 'fill-opacity': 0.9 });
}

/**
 * The outline of a module on the PCB, seen while it is unplugged (its body covers it otherwise). A click anywhere
 * inside plugs it in again: the cells give the PCB the same hit area (`body`) as the module above it.
 */
const footprint = (...shapes: string[]): string =>
  g({ fill: 'none', stroke: '#fff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }, ...shapes);

function servoCell(): Part {
  const s = BOARD_GEOMETRY.servoShaft;
  const y = s.y;
  const top = 7;
  const tip = 'Servo — D4 (click to plug / unplug)';
  const body = hitArea(470, y - 24, 92, 46);
  const wire = (dy: number, color: string): string => path(`M446,${y + dy}H478`, { stroke: color, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  /** The horn, turned by the view; `under` is its lower side, one sheet below. */
  const horn = (under: boolean): string =>
    g(
      { ...(under ? { 'data-with': BOARD_IDS.servoHorn } : { id: BOARD_IDS.servoHorn }), transform: `rotate(0 ${s.x} ${s.y})` },
      path(
        `M${s.x - 3.4},${s.y - 26}a3.4,3.4 0 0 1 6.8,0L${s.x + 5.6},${s.y}a5.6,5.6 0 0 1 -11.2,0z`,
        under ? { fill: '#98a1b2' } : { fill: '#ffffff', stroke: '#c3cad6', 'stroke-width': 0.7 },
      ),
      under ? '' : [-24, -18, -12].map((dy) => circle(s.x, s.y + dy, 1.2, { fill: '#7d8697' })).join('') + circle(s.x, s.y, 2.6, { fill: '#c3cad6', stroke: '#7d8697', 'stroke-width': 0.7 }),
    );
  return {
    flat: g(
      { id: BOARD_IDS.servo, ...interactive('switch', 'Servo module (D4) — plugged'), 'aria-checked': 'true' },
      title(tip),
      silkBox(440, PARTS_ROW.y, 152, PARTS_ROW.h, 'SERVO', 'D4'),
      body,
      statusText(BOARD_IDS.servoStatus, 488),
      g(
        { id: BOARD_IDS.servoModule },
        footprint(rect(474, y - 8, 84, 16, { rx: 2 }), rect(486, y - 16, 60, 32, { rx: 3 })),
        text(516, y + 3, 'SG90', { 'font-size': 8, 'text-anchor': 'middle' }),
        text(574, y + 4, '90°', { id: BOARD_IDS.servoAngle, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle' }),
      ),
    ),
    shadow: g({ 'data-plug': 'servo' }, boxShadow(480, y - 16, 70, 32, top)),
    raised: [
      pile(
        [444, y - 24, 118, 46],
        ...pluggedIn('servo', [
          face(1, wire(-5, '#7c4a1e'), wire(-0.5, '#dc2626'), wire(4, '#f59e0b')),
          ...boxSides(486, y - 16, 60, 32, 0, top, C.blue, 2),
          ...slices(3, 5, () => rect(474, y - 8, 84, 16, { rx: 2, fill: '#1c46a8' })),
          face(5, rect(474, y - 8, 84, 16, { rx: 2, fill: '#3b77f5' }), circle(480, y, 2.2, { fill: '#12306f' }), circle(552, y, 2.2, { fill: '#12306f' })),
          face(
            top,
            rect(486, y - 16, 60, 32, { rx: 2, fill: 'url(#z1-servo-top)', stroke: '#9dbcff', 'stroke-width': 0.7 }),
            text(533, y + 4, 'SG90', { 'font-size': 8, 'font-weight': 700, 'text-anchor': 'middle' }),
          ),
          face(top + 1, circle(s.x, s.y, 12, { fill: '#2f6bf0', stroke: '#9dbcff', 'stroke-width': 0.6 })),
          face(top + 2, circle(s.x, s.y, 4, { fill: '#98a1b2' })),
          { ...face(top + 3, horn(true)), slice: true },
          face(top + 4, horn(false), hitFor(BOARD_IDS.servo, tip, body)),
        ]),
      ),
    ],
  };
}

function ultrasonicCell(): Part {
  const bar = BOARD_GEOMETRY.ultrasonicBar;
  const boardTop = 3;
  const top = 9;
  const eyes = [636, 684];
  const tip = 'Ultrasonic HC-SR04 — TRIG D3, ECHO D2 (click to plug / unplug)';
  const body = hitArea(610, 130, 100, 50);
  const eye = (cx: number): string =>
    circle(cx, 156, 15, { fill: 'url(#z1-metal-top)', stroke: '#eef1f5', 'stroke-width': 0.7 }) +
    circle(cx, 156, 11, { fill: '#23262c' }) +
    circle(cx, 156, 11, { fill: 'url(#z1-buzzer)' }) +
    circle(cx, 156, 4, { fill: '#0b0c0e' });
  return {
    flat: g(
      {
        id: BOARD_IDS.ultrasonic,
        ...interactive('switch', 'Ultrasonic module (TRIG D3, ECHO D2) — plugged'),
        'aria-checked': 'true',
      },
      title(tip),
      silkBox(600, PARTS_ROW.y, 184, PARTS_ROW.h, 'ULTRASONIC', 'D3 · D2'),
      body,
      statusText(BOARD_IDS.ultrasonicStatus, 680),
      g(
        { id: BOARD_IDS.ultrasonicModule },
        footprint(rect(612, 134, 96, 44, { rx: 2 }), ...eyes.map((cx) => circle(cx, 156, 14))),
        text(746, 162, '50 cm', {
          id: BOARD_IDS.ultrasonicDistance,
          'font-size': 12,
          'font-weight': 700,
          'text-anchor': 'middle',
        }),
        rect(bar.x0 - 2, 188, bar.x1 - bar.x0 + 9, 6, { rx: 3, fill: '#2b1747', stroke: '#fff', 'stroke-opacity': 0.5 }),
        rect(bar.x0, 184, 5, 14, { id: BOARD_IDS.ultrasonicObstacle, rx: 1.5, fill: '#fbbf24' }),
      ),
    ),
    shadow: g({ 'data-plug': 'ultrasonic' }, boxShadow(612, 134, 96, 44, boardTop), ...eyes.map((cx) => tubeShadow(cx, 156, 14, 7))),
    raised: [
      pile(
        [612, 134, 96, 44],
        ...pluggedIn('ultrasonic', [
          ...boxSides(612, 134, 96, 44, boardTop - 2, boardTop, '#1e4bb8'),
          face(
            boardTop,
            rect(612, 134, 96, 44, { rx: 2, fill: 'url(#z1-sonic-top)', stroke: '#7ea3f5', 'stroke-width': 0.7 }),
            ...[616, 704].flatMap((x) => [138, 174].map((y) => circle(x, y, 1.8, { fill: C.pad }))),
          ),
          face(boardTop + 1, rect(654, 138, 12, 6, { rx: 3, fill: '#7d8697' })),
          face(boardTop + 2, rect(654, 138, 12, 6, { rx: 3, fill: 'url(#z1-plate)' })),
          ...eyes.flatMap((cx) => tubeSides(cx, 156, 15, boardTop, top, 'z1-tube-metal')),
          face(top, ...eyes.map(eye)),
          face(
            top + 1,
            g(
              { id: BOARD_IDS.ultrasonicPing, opacity: 0, fill: 'none', stroke: '#bfe0ff', 'stroke-width': 2 },
              ...eyes.flatMap((cx) => [circle(cx, 156, 19), circle(cx, 156, 25, { 'stroke-opacity': 0.5 })]),
            ),
            hitFor(BOARD_IDS.ultrasonic, tip, body),
          ),
        ]),
      ),
    ],
  };
}

function dhtCell(): Part {
  const top = 5;
  const tip = 'DHT22 temperature & humidity — D5 (click to plug / unplug)';
  const body = hitArea(801, 134, 32, 52);
  const slots: string[] = [];
  for (let y = 145; y <= 175; y += 6) slots.push(`M809,${y}h7M818,${y}h7`);
  return {
    flat: g(
      { id: BOARD_IDS.dht, ...interactive('switch', 'DHT22 module (D5) — plugged'), 'aria-checked': 'true' },
      title(tip),
      silkBox(792, PARTS_ROW.y, 120, PARTS_ROW.h, 'DHT22', 'D5'),
      body,
      statusText(BOARD_IDS.dhtStatus, 838),
      g(
        { id: BOARD_IDS.dhtModule },
        footprint(rect(803, 136, 28, 48, { rx: 3 })),
        text(840, 157, '24.0 °C', { id: BOARD_IDS.dhtTemp, 'font-size': 13, 'font-weight': 700 }),
        text(840, 177, '55.0 %', { id: BOARD_IDS.dhtHum, 'font-size': 13, 'font-weight': 700 }),
        text(817, 199, 'AM2302', { 'font-size': 7, 'text-anchor': 'middle', 'fill-opacity': 0.85 }),
      ),
    ),
    shadow: g({ 'data-plug': 'dht' }, boxShadow(803, 136, 28, 48, top)),
    raised: [
      pile(
        [803, 136, 28, 48],
        ...pluggedIn('dht', [
          ...boxSides(803, 136, 28, 48, 0, top, C.white, 3),
          face(
            top,
            rect(803, 136, 28, 48, { rx: 3, fill: '#fdfdfe', stroke: '#c9d0db', 'stroke-width': 0.8 }),
            path(slots.join(''), { stroke: '#7f8899', 'stroke-width': 3, 'stroke-linecap': 'round' }),
            hitFor(BOARD_IDS.dht, tip, body),
          ),
        ]),
      ),
    ],
  };
}

/** The DC motor stands on its cell with the propeller on top, so that it is seen turning. */
function motorCell(): Part {
  const hub = BOARD_GEOMETRY.motorHub;
  const top = 8;
  const blade = `M${hub.x},${hub.y}c-8.5,-8 -7.5,-22 1,-26c6.5,3 5.5,18 -1,26z`;
  const rotor = (below: boolean): string =>
    g(
      { ...(below ? { 'data-with': BOARD_IDS.motorRotor } : { id: BOARD_IDS.motorRotor }), transform: `rotate(0 ${hub.x} ${hub.y})` },
      ...[0, 120, 240].map((a) => path(blade, { fill: below ? '#b9680b' : '#ffb020', stroke: below ? undefined : '#ffd98a', 'stroke-width': below ? undefined : 0.7, transform: `rotate(${a} ${hub.x} ${hub.y})` })),
      circle(hub.x, hub.y, 5, { fill: below ? '#b9680b' : '#ffcf6b', stroke: below ? undefined : '#c97a10', 'stroke-width': below ? undefined : 0.8 }),
    );
  return {
    flat: g(
      { class: 'z1-motor' },
      title('DC motor — wired to the MOTOR terminal, driven by IN1 (A0)'),
      silkBox(920, PARTS_ROW.y, 70, PARTS_ROW.h, 'MOTOR', ''),
      text(982, 200, 'OFF', {
        id: BOARD_IDS.motorLabel,
        'font-size': 8,
        'font-weight': 700,
        'text-anchor': 'end',
        'fill-opacity': 0.7,
      }),
      text(928, 200, 'A0', { 'font-size': 8, 'fill-opacity': 0.9 }),
    ),
    shadow: tubeShadow(hub.x, hub.y, 17, top),
    raised: [
      pile(
        [hub.x - 18, hub.y - 18, 36, 36],
        ...tubeSides(hub.x, hub.y, 17, 0, top, 'z1-tube-metal'),
        face(top, circle(hub.x, hub.y, 17, { fill: 'url(#z1-metal-top)', stroke: '#eef1f5', 'stroke-width': 0.7 }), circle(hub.x, hub.y, 8, { fill: '#3a3e48' })),
        ...tubeSides(hub.x, hub.y, 2.4, top, top + 3, 'z1-tube-metal'),
        { ...face(top + 3, rotor(true)), slice: true },
        face(top + 4, circle(hub.x, hub.y, 26, { class: 'z1-spin-blur', fill: '#ffb020' }), rotor(false)),
      ),
    ],
  };
}

// --- right edge: MOTOR screw terminal and the plug-in headers ---

/** A right-edge plug-in header: gold pins (with the module's plug on them) and a rotated label on the left, pin names on the right. */
function edgeHeader(id: string, plug: string, y: number, label: string, pins: string[], tip: string, ariaLabel: string): Part {
  const pitch = 10;
  const h = pins.length * pitch + 4;
  const cx = 968;
  const mid = y + h / 2;
  const top = 7;
  const wires = ['#e11d48', '#f59e0b', '#22c55e', '#3b82f6'];
  return {
    flat: g(
      { id, ...interactive('switch', ariaLabel), 'aria-checked': 'true' },
      title(tip),
      hitArea(930, y - 3, 60, h + 6),
      ...pins.map((name, i) => text(cx + 11, y + 9.6 + i * pitch, name, { 'font-size': 7, 'fill-opacity': 0.95 })),
      text(948, mid, label, {
        'font-size': 7.5,
        'font-weight': 700,
        'text-anchor': 'middle',
        transform: `rotate(-90 948 ${mid})`,
      }),
    ),
    shadow: boxShadow(cx - 6, y, 12, h, 5),
    raised: [
      pile(
        [cx - 6, y, 12, h],
        ...pinHeader(cx - 6, y, 12, h, pins.map((_, i) => [cx, y + 7 + i * pitch] as const)),
        ...pluggedIn(plug, [
          ...boxSides(cx - 6, y + 1, 12, h - 2, 2, top, C.plastic, 1),
          face(
            top,
            rect(cx - 6, y + 1, 12, h - 2, { rx: 1, fill: '#3a3d46', stroke: '#5a5f6c', 'stroke-width': 0.6 }),
            ...pins.map((_, i) => circle(cx, y + 7 + i * pitch, 2.8, { fill: wires[i], stroke: '#0b0c0f', 'stroke-width': 0.8 })),
          ),
        ]),
        face(top, hitFor(id, tip, hitArea(cx - 12, y - 2, 24, h + 4))),
      ),
    ],
  };
}

function rightEdge(): Part {
  const top = 7;
  const y = 240;
  const screw = (cx: number): string =>
    circle(cx, y + 14, 7.4, { fill: '#0d5a2a' }) +
    circle(cx, y + 14, 6.2, { fill: 'url(#z1-metal-top)', stroke: '#7b8290', 'stroke-width': 0.7 }) +
    line(cx - 4, y + 12, cx + 4, y + 16, { stroke: '#4b5563', 'stroke-width': 1.8 });
  const parts = join([
    {
      flat: g(
        {},
        title('MOTOR screw terminal — connect a DC motor here; driven by IN1 (A0)'),
        hitArea(930, 214, 60, 74),
        text(960, 227, 'MOTOR', { 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }),
        text(960, y + 45, 'IN1 · A0', { 'font-size': 8, 'text-anchor': 'middle', 'fill-opacity': 0.95 }),
      ),
      shadow: boxShadow(938, y, 44, 32, top),
      raised: [
        pile(
          [938, y, 44, 32],
          ...boxSides(938, y, 44, 32, 0, top, C.terminal, 2),
          face(top, rect(938, y, 44, 32, { rx: 2, fill: C.terminal, stroke: '#86efac', 'stroke-width': 0.8 }), line(960, y, 960, y + 32, { stroke: '#15803d' }), screw(949), screw(971)),
        ),
      ],
    },
    edgeHeader(
      BOARD_IDS.servoHeader,
      'servo',
      298,
      'SERVO',
      ['S', '+', '−'],
      'SERVO header — D4 (click to plug / unplug the servo)',
      'Servo header (D4) — plugged',
    ),
    edgeHeader(
      BOARD_IDS.ultrasonicHeader,
      'ultrasonic',
      348,
      'ULTRASONIC',
      ['V', 'T', 'E', 'G'],
      'ULTRASONIC header — TRIG D3, ECHO D2 (click to plug / unplug the HC-SR04)',
      'Ultrasonic header (TRIG D3, ECHO D2) — plugged',
    ),
    edgeHeader(
      BOARD_IDS.dhtHeader,
      'dht',
      408,
      'DHT22',
      ['+', 'D', '−'],
      'DHT22 header — D5 (click to plug / unplug the sensor)',
      'DHT22 header (D5) — plugged',
    ),
  ]);
  return { ...parts, flat: g({ class: 'z1-edge' }, rect(928, 212, 64, 250, { rx: 7, class: 'z1-silk' }), parts.flat) };
}

// --- module grid ---

function potLdrCell(): Part {
  const p = BOARD_GEOMETRY.potCenter;
  const kx = BOARD_GEOMETRY.potLdrKnobX;
  const ldr = { x: 554, y: 290 };
  const body = 3;
  const top = 10;
  const switchTip = 'POT / LDR switch — chooses what A3 reads (click to toggle)';
  const potTip = 'Potentiometer — A3 (drag or scroll to turn the knob)';
  const parts = join([
    together([490, 232, 40, 14], [slideSwitch(490, 232, BOARD_IDS.potLdrKnob, kx.pot), hitAbove(4, BOARD_IDS.potLdrSwitch, switchTip, [488, 229, 44, 20])]),
    // potentiometer: a black body, a ribbed knob
    {
      flat: '',
      raised: [
        pile(
          [p.x - 27, p.y - 27, 54, 54],
          ...boxSides(p.x - 27, p.y - 27, 54, 54, 0, body, C.plastic, 3),
          face(body, rect(p.x - 27, p.y - 27, 54, 54, { rx: 3, fill: '#3a3e49', stroke: '#5c616e', 'stroke-width': 0.8 }), circle(p.x, p.y, 25, { fill: '#17181c' })),
          ...tubeSides(p.x, p.y, 23, body, top, 'z1-tube-knob'),
          face(
            top,
            circle(p.x, p.y, 23, { fill: 'url(#z1-knob-top)', stroke: '#8290ad', 'stroke-width': 0.9 }),
            circle(p.x, p.y, 16.5, { fill: 'none', stroke: '#000', 'stroke-opacity': 0.35, 'stroke-width': 1 }),
            g(
              { id: BOARD_IDS.potKnob, transform: `rotate(0 ${p.x} ${p.y})` },
              line(p.x, p.y - 6, p.x, p.y - 19, { stroke: '#fff', 'stroke-width': 3.4, 'stroke-linecap': 'round' }),
            ),
            hitFor(BOARD_IDS.pot, potTip, circle(p.x, p.y, 25, { fill: '#000', 'fill-opacity': 0 })),
          ),
        ),
      ],
      shadow: boxShadow(p.x - 27, p.y - 27, 54, 54, body) + tubeShadow(p.x, p.y, 22, top),
    },
    // LDR: a disc with its serpentine track on two legs
    {
      flat: '',
      raised: [
        pile(
          [ldr.x - 15, ldr.y - 15, 30, 30],
          face(1, path(`M546,${ldr.y}v14h4v-14zM558,${ldr.y}v14h4v-14z`, { fill: '#9aa1ae' })),
          ...tubeSides(ldr.x, ldr.y, 15, 1, 4, 'z1-tube-ldr'),
          face(
            4,
            circle(ldr.x, ldr.y, 15, { fill: 'url(#z1-ldr-top)', stroke: '#c98a4d', 'stroke-width': 0.9 }),
            path(`M544,${ldr.y - 7.5}h20v5h-20v5h20v5h-20`, { fill: 'none', stroke: '#b3321f', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
          ),
        ),
      ],
      shadow: tubeShadow(ldr.x, ldr.y, 15, 4),
    },
  ]);
  return {
    ...parts,
    flat: g(
      { class: 'z1-potldr' },
      silkBox(440, 212, 152, 120, 'POT / LDR'),
      text(584, 227, 'A3 = 512', { id: BOARD_IDS.potLdrValue, 'font-size': 9.5, 'text-anchor': 'end', 'font-weight': 700 }),
      // POT / LDR slide switch
      g(
        { id: BOARD_IDS.potLdrSwitch, ...interactive('button', 'POT / LDR switch — A3 reads the potentiometer') },
        title(switchTip),
        hitArea(464, 230, 92, 20),
        text(486, 243, 'POT', { id: BOARD_IDS.potLdrLabelPot, 'font-size': 8.5, 'font-weight': 700, 'text-anchor': 'end' }),
        text(534, 243, 'LDR', { id: BOARD_IDS.potLdrLabelLdr, 'font-size': 8.5, 'font-weight': 700, 'fill-opacity': 0.6 }),
      ),
      g(
        {
          id: BOARD_IDS.pot,
          ...interactive('slider', 'Potentiometer (A3)'),
          'aria-valuemin': 0,
          'aria-valuemax': 1023,
          'aria-valuenow': 512,
        },
        title(potTip),
        hitArea(p.x - 27, p.y - 27, 54, 66),
        text(p.x, 327.5, 'POT', { 'font-size': 8.5, 'font-weight': 700, 'text-anchor': 'middle' }),
      ),
      g(
        { class: 'z1-ldr' },
        title('LDR light sensor — A3 (the light level is set in the inputs panel)'),
        hitArea(528, 262, 52, 68),
        // the light that falls on the sensor
        circle(ldr.x, ldr.y, 38, { id: BOARD_IDS.ldrRing, fill: '#ffe680', opacity: 0.3, mask: 'url(#z1-halo)' }),
        text(ldr.x, 327.5, 'LDR', { 'font-size': 8.5, 'font-weight': 700, 'text-anchor': 'middle' }),
      ),
    ),
  };
}

function sevenSegCell(): Part {
  const ids = BOARD_IDS.segments;
  const cx = 645;
  const t = 5.2;
  const top = 6;
  const segs = [
    hSeg(cx, 246, 25, t),
    vSeg(cx + 12.5, 257, 22, t),
    vSeg(cx + 12.5, 279, 22, t),
    hSeg(cx, 290, 25, t),
    vSeg(cx - 12.5, 279, 22, t),
    vSeg(cx - 12.5, 257, 22, t),
    hSeg(cx, 268, 25, t),
  ];
  const chip = dip(610, 309, 80, 15, 8, '74HC595');
  return {
    flat: g(
      { class: 'z1-sevenseg' },
      title('7 Segment (74HC595) — DATA D12, LATCH D11, CLK D10'),
      silkBox(596, 212, 108, 120, '7 Segment', 'D12-D10'),
      hitArea(600, 230, 100, 100),
    ),
    shadow: boxShadow(622, 238, 52, 60, top) + (chip.shadow ?? ''),
    raised: [
      pile(
        [622, 238, 52, 60],
        ...boxSides(622, 238, 52, 60, 0, top, '#e3e7ee', 2),
        face(
          top,
          rect(622, 238, 52, 60, { rx: 2, fill: C.segBg, stroke: '#6d5257', 'stroke-width': 0.8 }),
          ...segs.map((points, i) => el('polygon', { id: ids[i], class: 'z1-seg', points })),
          circle(667, 290, 3, { id: ids[7], class: 'z1-seg' }),
          rect(622, 238, 52, 60, { rx: 2, fill: 'url(#z1-gloss)', opacity: 0.45 }),
        ),
      ),
      ...(chip.raised ?? []),
    ],
  };
}

function buzzerCell(): Part {
  const top = 8;
  const c = { x: 758, y: 283 };
  const arc = (r: number): string => {
    const x = c.x + r * Math.cos((40 * Math.PI) / 180);
    const dy = r * Math.sin((40 * Math.PI) / 180);
    const left = 2 * c.x - x;
    return (
      `M${fmt(x)},${fmt(c.y - dy)}A${r},${r} 0 0 1 ${fmt(x)},${fmt(c.y + dy)}` +
      `M${fmt(left)},${fmt(c.y - dy)}A${r},${r} 0 0 0 ${fmt(left)},${fmt(c.y + dy)}`
    );
  };
  return {
    flat: g(
      { class: 'z1-buzzer' },
      title('Buzzer — D8 (active buzzer: sounds when HIGH, also follows tone())'),
      silkBox(708, 212, 100, 120, 'BUZZER', 'D8'),
      hitArea(712, 230, 92, 100),
      text(721, 256, '+', { 'font-size': 13, 'font-weight': 700 }),
      text(758, 327, '', { id: BOARD_IDS.buzzerFreq, 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }),
    ),
    shadow: tubeShadow(c.x, c.y, 29, top),
    raised: [
      pile(
        [c.x - 29, c.y - 29, 58, 58],
        ...tubeSides(c.x, c.y, 29, 0, top, 'z1-tube-dark'),
        face(
          top,
          circle(c.x, c.y, 29, { fill: 'url(#z1-buzzer)', stroke: '#5d626f', 'stroke-width': 0.9 }),
          circle(c.x, c.y, 21, { fill: 'none', stroke: '#000', 'stroke-opacity': 0.4 }),
          circle(c.x, c.y, 5, { fill: '#050506', stroke: '#4b4f5a', 'stroke-width': 1 }),
        ),
        face(
          top + 1,
          g(
            { id: BOARD_IDS.buzzerWaves, opacity: 0 },
            ...[35, 41, 47].map((r, i) => path(arc(r), { class: `z1-wave z1-wave-${i + 1}`, fill: 'none', stroke: '#ffe28a', 'stroke-width': 2.4, 'stroke-linecap': 'round' })),
          ),
        ),
      ),
    ],
  };
}

function motorDriverCell(): Part {
  const { raised, shadow } = join([dip(826, 243, 80, 24, 8, 'L293D'), capacitor(866, 304, 15, 9)]);
  return {
    raised,
    shadow,
    flat: g(
      { class: 'z1-motor-driver' },
      title('Motor driver IN1 — A0 (on/off only)'),
      silkBox(812, 212, 108, 120, 'Motor Driver', 'A0'),
      hitArea(816, 230, 100, 100),
    ),
  };
}

function ledRow(): Part {
  const smdLed = (id: string, glowId: string, cx: number, color: string, label: string, pin: string, tip: string): Part => ({
    flat: g(
      {},
      title(tip),
      hitArea(cx - 34, 352, 68, 102),
      text(cx, 437, label, { 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }),
      text(cx, 451, pin, { 'font-size': 9.5, 'text-anchor': 'middle', 'fill-opacity': 0.95 }),
    ),
    shadow: boxShadow(cx - 14, 388, 28, 18, 2),
    raised: [
      pile(
        [cx - 18, 388, 36, 18],
        face(1, rect(cx - 18, 390, 6, 14, { fill: 'url(#z1-plate)' }), rect(cx + 12, 390, 6, 14, { fill: 'url(#z1-plate)' })),
        ...boxSides(cx - 14, 388, 28, 18, 0, 2, C.white, 2),
        face(
          2,
          rect(cx - 14, 388, 28, 18, { rx: 2, fill: '#fbfcfd', stroke: '#cfd5df', 'stroke-width': 0.8 }),
          rect(cx - 9, 391, 18, 12, { id, rx: 3, fill: color, opacity: 0.45 }),
        ),
        face(3, halo(glowId, cx, 397, 56, color, 17)),
      ),
    ],
  });
  const pads = [
    [464, 382],
    [490, 382],
    [464, 406],
    [490, 406],
  ];
  const parts = join([
    {
      flat: g(
        {},
        title('RGB (WS2812) — D9'),
        hitArea(446, 352, 68, 102),
        text(480, 437, 'RGB', { 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }),
        text(480, 451, 'D9', { 'font-size': 9.5, 'text-anchor': 'middle', 'fill-opacity': 0.95 }),
      ),
      shadow: boxShadow(464, 381, 32, 32, 2),
      raised: [
        pile(
          [461, 381, 38, 32],
          face(1, ...pads.map(([x, y]) => rect(x - 3, y, 12, 6, { fill: 'url(#z1-plate)' }))),
          ...boxSides(464, 381, 32, 32, 0, 2, C.white, 2),
          face(
            2,
            rect(464, 381, 32, 32, { rx: 2, fill: '#fbfcfd', stroke: '#cfd5df', 'stroke-width': 0.8 }),
            circle(480, 397, 12, { id: BOARD_IDS.rgb, fill: '#e5e7eb', stroke: '#c3cad6', 'stroke-width': 0.8 }),
          ),
          face(3, halo(BOARD_IDS.rgbGlow, 480, 397, 62, '#ffffff', 19)),
        ),
      ],
    },
    smdLed(BOARD_IDS.ledRed, BOARD_IDS.ledRedGlow, 560, C.red, 'RED', 'A1', 'Red LED — A1'),
    smdLed(BOARD_IDS.ledGreen, BOARD_IDS.ledGreenGlow, 640, C.green, 'GREEN', 'A2', 'Green LED — A2'),
  ]);
  return { ...parts, flat: g({ class: 'z1-leds' }, silkBox(440, 342, 240, 120, ''), parts.flat) };
}

/** Where the two push buttons are, and the pin and key of each. */
const BUTTONS = [
  { id: BOARD_IDS.buttonA, capId: BOARD_IDS.buttonACap, cx: 743, label: 'Button 1', sub: 'D7 · key 1', tip: 'Button 1 — D7 (hold, or press key 1)' },
  { id: BOARD_IDS.buttonB, capId: BOARD_IDS.buttonBCap, cx: 861, label: 'Button 2', sub: 'D6 · key 2', tip: 'Button 2 — D6 (hold, or press key 2)' },
] as const;
const BUTTON_Y = 396;
const BUTTON_BODY = 3;

function buttonRow(): Part {
  const parts = BUTTONS.map(({ id, cx, label, sub, tip }): Part => {
    const y = BUTTON_Y;
    const rivets = [-17, 17].flatMap((dx) => [-17, 17].map((dy) => circle(cx + dx, y + dy, 2.8, { fill: '#8d95a4', stroke: '#c9ced7', 'stroke-width': 0.6 })));
    return {
      flat: g(
        { id, ...interactive('button', tip), class: 'z1-click z1-button', 'aria-pressed': 'false' },
        title(tip),
        hitArea(cx - 30, y - 34, 60, 64),
        text(cx, 440, label, { 'font-size': 11, 'font-weight': 700, 'text-anchor': 'middle' }),
        text(cx, 453, sub, { 'font-size': 9.5, 'text-anchor': 'middle', 'fill-opacity': 0.95 }),
      ),
      shadow: boxShadow(cx - 23, y - 23, 46, 46, BUTTON_BODY) + tubeShadow(cx, y, 15, 7) + boxShadow(cx + 30, y - 4, 13, 8, 1),
      raised: [
        pile(
          [cx - 23, y - 23, 66, 46],
          // the resistor next to the button
          face(1, rect(cx + 30, y - 4, 13, 8, { rx: 1, fill: 'url(#z1-plate)' }), rect(cx + 33, y - 4, 7, 8, { fill: '#1b1c20' })),
          ...boxSides(cx - 23, y - 23, 46, 46, 0, BUTTON_BODY, C.plastic, 3),
          face(
            BUTTON_BODY,
            rect(cx - 23, y - 23, 46, 46, { rx: 3, fill: '#3a3e49', stroke: '#666c7a', 'stroke-width': 0.8 }),
            ...rivets,
            circle(cx, y, 18, { fill: '#17181c' }),
            hitFor(id, tip, hitArea(cx - 23, y - 23, 46, 46)),
          ),
        ),
      ],
    };
  });
  const all = join(parts);
  return { ...all, flat: g({ class: 'z1-buttons' }, silkBox(684, 342, 236, 120, ''), all.flat) };
}

// ---------------------------------------------------------------------------
// The whole board
// ---------------------------------------------------------------------------

const WHOLE_BOARD: Area = [0, 0, BOARD_VIEWBOX.width, BOARD_VIEWBOX.height];

/**
 * One sheet, `z` sheets above the PCB; style.css reads its height and its area from the custom properties. A screen
 * reader gets the words on it (the LCD's, say), not one more nameless picture: the PCB sheet names all the parts.
 */
const sheet = (z: number, [x, y, w, h]: Area, className: string, markup: string): string =>
  el(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      ...(markup.includes('<text') ? { role: 'none' } : { 'aria-hidden': 'true' }),
      class: `z1-level ${className}`.trim(),
      viewBox: `${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)}`,
      style: `--z:${fmt(z * LEVEL)};--x:${fmt(x)};--y:${fmt(y)};--w:${fmt(w)};--h:${fmt(h)}`,
    },
    markup,
  );

/** The sheets of one pile, from the PCB up: what lies at the same height shares a sheet. */
function drawPile({ area, sheets }: Pile): string {
  const byHeight = new Map<number, { slices: string; faces: string }>();
  for (const { z, markup, slice } of sheets) {
    const level = byHeight.get(z) ?? { slices: '', faces: '' };
    byHeight.set(z, level);
    level[slice ? 'slices' : 'faces'] += markup;
  }
  return [...byHeight]
    .sort(([a], [b]) => a - b)
    .map(([z, { slices, faces }]) =>
      faces ? sheet(z, area, 'z1-face', (slices && g({ class: 'z1-slices' }, slices)) + faces) : sheet(z, area, 'z1-slices', slices),
    )
    .join('');
}

/** A button cap: a pile of its own, which style.css pushes down while the button is pressed. */
function buttonCap({ id, capId, cx, tip }: (typeof BUTTONS)[number]): string {
  const y = BUTTON_Y;
  const top = BUTTON_BODY + 4;
  return el(
    'div',
    { class: 'z1-cap', 'data-cap': id },
    drawPile(
      pile(
        [cx - 16, y - 16, 32, 32],
        ...tubeSides(cx, y, 15.5, BUTTON_BODY, top, 'z1-tube-cap'),
        face(
          top,
          g(
            { id: capId, class: 'z1-button-cap' },
            circle(cx, y, 15.5, { class: 'z1-button-face', fill: 'url(#z1-cap)', stroke: '#fff', 'stroke-width': 0.8 }),
            circle(cx, y, 15.5, { class: 'z1-button-face-down', fill: 'url(#z1-cap-pressed)', stroke: '#dfe3ea', 'stroke-width': 0.8 }),
            circle(cx, y, 10.5, { fill: 'none', stroke: '#7d8697', 'stroke-opacity': 0.45, 'stroke-width': 1 }),
          ),
          hitFor(id, tip, circle(cx, y, 18, { fill: '#000', 'fill-opacity': 0 })),
        ),
      ),
    ),
  );
}

/**
 * The complete board: the PCB sheet `<svg id="z1-board">` (viewBox 0 0 1000 500) and the piles that stand on it.
 * board-scene.ts puts it on its stage.
 */
export const BOARD_MARKUP: string = (() => {
  const sections = [
    pcb(),
    unoSection(),
    lcdControls(),
    lcdSection(),
    logo(),
    servoCell(),
    ultrasonicCell(),
    dhtCell(),
    motorCell(),
    rightEdge(),
    potLdrCell(),
    sevenSegCell(),
    buzzerCell(),
    motorDriverCell(),
    ledRow(),
    buttonRow(),
  ];
  const { flat, raised, shadow } = join(sections);
  return [
    // the thickness of the PCB
    ...[-2, -1].map((z) => el('div', { class: 'z1-pcb-edge', style: `--z:${z * LEVEL}` })),
    el(
      'svg',
      {
        id: BOARD_IDS.root,
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: WHOLE_BOARD.join(' '),
        role: 'group',
        'aria-label': 'ZERO1 Smart Board',
        class: 'z1-board-svg',
      },
      title('ZERO1 Smart Board') + defs() + flat,
    ),
    sheet(0.2, WHOLE_BOARD, 'z1-shadows', g({ filter: 'url(#z1-soft)' }, shadow)),
    ...raised.map(drawPile),
    ...BUTTONS.map(buttonCap),
  ].join('');
})();
