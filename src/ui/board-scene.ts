/**
 * The 3D view of the board: how the stack of sheets of board-svg.ts is held.
 *
 * At rest the board leans back a little, so that its parts show their height.
 * It follows the mouse by a few degrees, dragging an empty part of the board
 * turns it (double-click or **Reset view** puts it back), and **Flat** shows the
 * plain drawing from above; the choice is remembered. The board is made smaller
 * as it turns, so that all of it stays in the picture. Only the transform of one
 * element changes: the sheets are drawn once and moved by the graphics card. A
 * computer that is too slow for that stops following the mouse.
 *
 * Nothing here knows what the parts are: board-view.ts animates them and handles
 * their clicks. A press that starts on a control never turns the board.
 */

/** localStorage key of the chosen view (`3d` | `flat`; anything else shows 3D). */
export const VIEW_STORAGE_KEY = 'z1.board-view';

export interface BoardSceneOptions {
  /** Remember the chosen view (default true). The review frame touches no storage at all. */
  persist?: boolean;
}

export interface BoardScene {
  /** The element that holds the sheets; board-view.ts keeps the state its styles depend on in its `data-…`. */
  readonly world: HTMLElement;
  /** Remove the listeners (the caller empties the container). */
  destroy(): void;
}

/** Turn around the horizontal (`x`) and the vertical axis (`y`), in degrees. */
interface Pose {
  x: number;
  y: number;
}

const REST: Pose = { x: 24, y: -7 };
/** How far the board leans after the mouse, at the edges of the stage. */
const FOLLOW: Pose = { x: 2.5, y: 4 };
/** The board can be turned this far; beyond it the labels cannot be read and the undersides would show. */
const TURN_LIMIT = { x: [0, 60], y: [-55, 55] } as const;
const TURN_DEG_PER_PX = 0.32;
/** A press that moves less than this is a click. */
const DRAG_START_PX = 4;
/**
 * Following the mouse stops for good when most of this many frames took longer than `SLOW_FRAME_MS`. The board then
 * stays as it is until the mouse leaves: going back at once would take a control away from under the mouse.
 */
const FRAMES_MEASURED = 24;
const SLOW_FRAME_MS = 50;

/**
 * The camera, in hundredths of the width of the stage: `perspective` and `perspective-origin` of `.z1-camera` in
 * style.css, measured from the middle of the board, and how far from there the turned board may reach.
 */
const CAMERA = { distance: 280, originY: -15 } as const;
const BOARD_HALF = { x: 50, y: 25 } as const;
/** The width of the board and of the stage, in board units. */
const BOARD_WIDTH = 1000;
const REACH = { x: 50, y: 25.5 } as const;
/** What a press never turns the board from: the controls on the board and the buttons of the view. */
const CONTROLS = '.z1-click, .z1-hit, button';

interface Turn {
  pointerId: number;
  startX: number;
  startY: number;
  from: Pose;
  /** The pointer moved far enough: the board turns with it. */
  moving: boolean;
}

/** Put the board drawing `markup` on its stage inside `container`. */
export function createBoardScene(container: HTMLElement, markup: string, { persist = true }: BoardSceneOptions = {}): BoardScene {
  container.innerHTML = `
    <div class="z1-view-tools">
      <span class="z1-view-hint">Drag the board to turn it</span>
      <button type="button" class="z1-btn z1-btn-small" data-role="view-reset" hidden>Reset view</button>
      <div class="z1-view-switch" role="group" aria-label="View of the board">
        <button type="button" data-role="view-3d" title="Show the board in 3D">3D</button>
        <button type="button" data-role="view-flat" title="Show the board from above">Flat</button>
      </div>
    </div>
    <div class="z1-scene"><div class="z1-camera"><div class="z1-world"><div class="z1-ground"></div>${markup}</div></div></div>`;
  const find = <T extends HTMLElement>(selector: string): T => container.querySelector<T>(selector)!;
  const world = find('.z1-world');
  const stage = find('.z1-scene');
  const button3d = find<HTMLButtonElement>('[data-role="view-3d"]');
  const buttonFlat = find<HTMLButtonElement>('[data-role="view-flat"]');
  const buttonReset = find<HTMLButtonElement>('[data-role="view-reset"]');
  const calm = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  let flat = persist && loadView() === 'flat';
  let pose: Pose = { ...REST };
  let lean: Pose = { x: 0, y: 0 };
  let turn: Turn | null = null;
  /** The board does not lean yet as far as `lean` says. */
  let leaning = false;
  /** The pending `nextFrame`; when the frame before it began, if that one moved the board; how long such frames took. */
  let frame = 0;
  let movedAt: number | null = null;
  let frameTimes: number[] = [];
  let tooSlow = false;

  const isTurned = (): boolean => pose.x !== REST.x || pose.y !== REST.y;

  const show = (): void => {
    container.dataset.view = flat ? 'flat' : '3d';
    container.classList.toggle('is-turning', turn?.moving === true);
    button3d.setAttribute('aria-pressed', String(!flat));
    buttonFlat.setAttribute('aria-pressed', String(flat));
    buttonReset.hidden = flat || !isTurned();
    // On the element itself, not in custom properties: those would restyle every shape on the board.
    world.style.transform = flat ? '' : transformOf({ x: pose.x + lean.x, y: pose.y + lean.y });
  };

  /** Lean after the mouse, once per frame. */
  const follow = (to: Pose): void => {
    lean = to;
    leaning = true;
    if (frame === 0) frame = requestAnimationFrame(nextFrame);
  };
  /**
   * Shows the new lean, and asks for the frame after it: only from one frame to the next can one tell how long
   * moving the board takes this computer (the mouse may rest, or move slowly).
   */
  const nextFrame = (now: number): void => {
    frame = 0;
    if (movedAt !== null) frameTimes.push(now - movedAt);
    movedAt = null;
    if (frameTimes.length === FRAMES_MEASURED) {
      tooSlow = frameTimes.sort((a, b) => a - b)[FRAMES_MEASURED / 2]! > SLOW_FRAME_MS;
      frameTimes = [];
    }
    if (!leaning) return;
    leaning = false;
    show();
    if (tooSlow) return;
    movedAt = now;
    frame = requestAnimationFrame(nextFrame);
  };

  const setFlat = (on: boolean): void => {
    flat = on;
    lean = { x: 0, y: 0 };
    if (persist) saveView(on ? 'flat' : '3d');
    show();
  };
  const reset = (): void => {
    const focused = document.activeElement === buttonReset;
    pose = { ...REST };
    show();
    if (focused) button3d.focus(); // the button is gone now
  };

  const endTurn = (): void => {
    turn = null;
    show();
  };
  const onDown = (e: PointerEvent): void => {
    if (flat || e.button !== 0 || isControl(e.target)) return;
    turn = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, from: { ...pose }, moving: false };
  };
  const onMove = (e: PointerEvent): void => {
    if (flat) return;
    if (turn?.pointerId === e.pointerId && e.buttons === 0) endTurn(); // let go outside the stage, before `capture`
    if (turn && turn.pointerId === e.pointerId) {
      const dx = e.clientX - turn.startX;
      const dy = e.clientY - turn.startY;
      if (!turn.moving) {
        if (Math.hypot(dx, dy) < DRAG_START_PX) return;
        turn.moving = true;
        capture(container, e.pointerId);
      }
      pose = {
        x: clamp(turn.from.x - dy * TURN_DEG_PER_PX, TURN_LIMIT.x),
        y: clamp(turn.from.y + dx * TURN_DEG_PER_PX, TURN_LIMIT.y),
      };
      show();
      return;
    }
    // Follow the mouse, but not away from under it: keep still while it is on a control or turns the knob. And for
    // people who asked for less motion.
    if (e.pointerType !== 'mouse' || e.buttons !== 0 || isControl(e.target) || tooSlow || calm?.matches) return;
    const box = container.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const across = clamp(((e.clientX - box.left) / box.width) * 2 - 1, [-1, 1]);
    const along = clamp(((e.clientY - box.top) / box.height) * 2 - 1, [-1, 1]);
    follow({ x: -along * FOLLOW.x, y: across * FOLLOW.y });
  };
  const onUp = (e: PointerEvent): void => {
    if (turn?.pointerId === e.pointerId) endTurn();
  };
  /** The browser took the pointer over: the finger scrolls the page, and never meant to turn the board. */
  const onCancel = (e: PointerEvent): void => {
    if (turn?.pointerId !== e.pointerId) return;
    pose = turn.from;
    endTurn();
  };
  const onLeave = (e: PointerEvent): void => {
    if (!flat && !turn && e.buttons === 0) follow({ x: 0, y: 0 });
  };
  const onDoubleClick = (e: MouseEvent): void => {
    if (!flat && !isControl(e.target)) reset();
  };

  button3d.addEventListener('click', () => setFlat(false));
  buttonFlat.addEventListener('click', () => setFlat(true));
  buttonReset.addEventListener('click', reset);
  const listeners: [string, (e: never) => void][] = [
    ['pointerdown', onDown],
    ['pointermove', onMove],
    ['pointerup', onUp],
    ['pointercancel', onCancel],
    ['pointerleave', onLeave],
    ['dblclick', onDoubleClick],
  ];
  for (const [type, handler] of listeners) container.addEventListener(type, handler as EventListener);
  // The board unit of style.css is made of container units, which came with Safari 16 (2022) and Chrome 105. The
  // tablets of a school can be older: without the unit, no sheet has a size or a place.
  let sizes: ResizeObserver | null = null;
  if (typeof CSS === 'object' && !CSS.supports('width', '1cqw')) {
    const measure = (): void => stage.style.setProperty('--u', `${stage.clientWidth / BOARD_WIDTH}px`);
    sizes = new ResizeObserver(measure);
    sizes.observe(stage);
    measure();
  }
  show();

  return {
    world,
    destroy() {
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      for (const [type, handler] of listeners) container.removeEventListener(type, handler as EventListener);
      container.classList.remove('is-turning');
      delete container.dataset.view;
    },
  };
}

/** The transform that shows the board turned to `pose`, as large as fits. */
const transformOf = (pose: Pose): string => {
  const size = Math.round(fittingSize(pose) * 1000) / 1000;
  return `scale3d(${size}, ${size}, ${size}) rotateX(${round(pose.x)}deg) rotateY(${round(pose.y)}deg)`;
};

/**
 * The size (at most 1) at which the board, turned to `pose`, stays within `REACH`: each of its corners is turned the
 * way CSS does it, and the equation of the perspective, `at = origin + (size·p − origin) · d / (d − size·z)`, solved
 * for `size` at the border that the corner is nearest to.
 */
export function fittingSize({ x, y }: Pose): number {
  const [sinX, cosX, sinY, cosY] = [Math.sin(rad(x)), Math.cos(rad(x)), Math.sin(rad(y)), Math.cos(rad(y))];
  const { distance: d, originY } = CAMERA;
  let size = 1;
  const keepWithin = (p: number, z: number, reach: number, origin: number): void => {
    const border = p < 0 ? -reach : reach;
    const limit = (border * d) / (p * d + (border - origin) * z);
    if (limit > 0) size = Math.min(size, limit);
  };
  for (const cornerX of [-BOARD_HALF.x, BOARD_HALF.x]) {
    for (const cornerY of [-BOARD_HALF.y, BOARD_HALF.y]) {
      const z = cornerY * sinX - cornerX * sinY * cosX;
      keepWithin(cornerX * cosY, z, REACH.x, 0);
      keepWithin(cornerY * cosX + cornerX * sinY * sinX, z, REACH.y, originY);
    }
  }
  return size;
}

const rad = (deg: number): number => (deg * Math.PI) / 180;
const isControl = (target: EventTarget | null): boolean => target instanceof Element && target.closest(CONTROLS) !== null;
const round = (v: number): number => Math.round(v * 100) / 100;
const clamp = (v: number, [min, max]: readonly [number, number]): number => Math.min(max, Math.max(min, v));

/** Keep turning while the pointer is outside the stage. */
function capture(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture?.(pointerId);
  } catch {
    // The pointer is already gone; the board turns while the pointer is over it.
  }
}

function loadView(): string | null {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY);
  } catch {
    return null; // storage is blocked in this browser
  }
}

function saveView(view: '3d' | 'flat'): void {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    // Not remembered; nothing else depends on it.
  }
}
