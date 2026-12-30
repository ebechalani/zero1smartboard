// @vitest-environment happy-dom
/**
 * The 3D stage of the board (happy-dom, src/ui/board-scene.ts): the 3D | Flat switch and its memory,
 * turning the board by dragging it and putting it back, that a press on a control never turns it,
 * following the mouse (and when not to: reduced motion, a slow computer), and that the turned board
 * always stays inside its stage. The look itself is checked in a real browser.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIEW_STORAGE_KEY, createBoardScene, fittingSize, type BoardScene, type BoardSceneOptions } from '../src/ui/board-scene';

/** A sheet with a control on it and one above it, like those of board-svg.ts. */
const MARKUP = '<svg id="pcb"><rect id="empty"></rect><g class="z1-click" id="knob"></g></svg><svg class="z1-level"><g class="z1-hit" id="above"></g></svg>';

let scenes: BoardScene[] = [];
/** The frames the page waits for; `frame(now)` lets the next one happen. */
let frames: Map<number, FrameRequestCallback>;
const frame = (now: number): void => {
  const due = [...frames.values()];
  frames.clear();
  for (const callback of due) callback(now);
};

function setup(options?: BoardSceneOptions) {
  const stage = document.createElement('div');
  document.body.appendChild(stage);
  stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 300, right: 600, bottom: 300, x: 0, y: 0, toJSON: () => ({}) });
  const scene = createBoardScene(stage, MARKUP, options);
  scenes.push(scene);
  const button = (role: string) => stage.querySelector<HTMLButtonElement>(`[data-role="view-${role}"]`)!;
  const send = (type: string, x: number, y: number, init: PointerEventInit = {}, on: Element = stage.querySelector('#empty')!) =>
    on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, pointerType: 'mouse', clientX: x, clientY: y, ...init }));
  /** Press at (100, 100), move by (dx, dy), let go. */
  const drag = (dx: number, dy: number, on?: Element) => {
    send('pointerdown', 100, 100, { buttons: 1 }, on);
    send('pointermove', 100 + dx, 100 + dy, { buttons: 1 }, on);
    send('pointerup', 100 + dx, 100 + dy, {}, on);
  };
  /** The turn around the horizontal and the vertical axis, in degrees. */
  const angles = () => {
    const [, x, y] = /rotateX\(([-\d.]+)deg\) rotateY\(([-\d.]+)deg\)/.exec(scene.world.style.transform) ?? [];
    return { x: Number(x), y: Number(y) };
  };
  return { stage, scene, button, send, drag, angles };
}

const REST = { x: 24, y: -7 };

beforeEach(() => {
  localStorage.clear();
  frames = new Map();
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => (frames.set(++id, callback), id));
  vi.stubGlobal('cancelAnimationFrame', (handle: number) => void frames.delete(handle));
});
afterEach(() => {
  for (const scene of scenes.splice(0)) scene.destroy();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('3D and Flat', () => {
  it('opens in 3D, leaning back a little, with the drawing on the stage', () => {
    const { stage, scene, button, angles } = setup();
    expect(stage.dataset.view).toBe('3d');
    expect(scene.world.querySelector('#pcb')).not.toBeNull();
    expect(angles()).toEqual(REST);
    expect(button('3d').getAttribute('aria-pressed')).toBe('true');
    expect(button('flat').getAttribute('aria-pressed')).toBe('false');
    expect(button('reset').hidden).toBe(true);
  });

  it('Flat shows the plain drawing, 3D brings the relief back, and the choice is remembered', () => {
    const first = setup();
    first.button('flat').click();
    expect(first.stage.dataset.view).toBe('flat');
    expect(first.scene.world.style.transform).toBe('');
    expect(first.button('flat').getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem(VIEW_STORAGE_KEY)).toBe('flat');
    first.drag(80, 0); // a flat board does not turn
    expect(first.scene.world.style.transform).toBe('');

    const second = setup(); // the page is opened again
    expect(second.stage.dataset.view).toBe('flat');
    second.button('3d').click();
    expect(second.angles()).toEqual(REST);
    expect(localStorage.getItem(VIEW_STORAGE_KEY)).toBe('3d');
  });

  it('touches no storage when told so (the review frame)', () => {
    localStorage.setItem(VIEW_STORAGE_KEY, 'flat');
    const read = vi.spyOn(Storage.prototype, 'getItem');
    const write = vi.spyOn(Storage.prototype, 'setItem');
    const { stage, button } = setup({ persist: false });
    expect(stage.dataset.view).toBe('3d');
    button('flat').click();
    expect(stage.dataset.view).toBe('flat');
    expect(read).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });

  it('works where the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const { stage, button } = setup();
    expect(stage.dataset.view).toBe('3d');
    button('flat').click();
    expect(stage.dataset.view).toBe('flat');
  });
});

describe('turning the board', () => {
  it('turns with a drag; Reset view and a double-click put it back', () => {
    const { stage, button, drag, angles } = setup();
    drag(50, -25); // to the right and up
    expect(angles()).toEqual({ x: 32, y: 9 });
    expect(button('reset').hidden).toBe(false);
    button('reset').click();
    expect(angles()).toEqual(REST);
    expect(button('reset').hidden).toBe(true);
    drag(50, 0);
    stage.querySelector('#empty')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(angles()).toEqual(REST);
  });

  it('stops where the labels could no longer be read, and never shows the underside', () => {
    const { drag, angles } = setup();
    drag(2000, -2000);
    expect(angles()).toEqual({ x: 60, y: 55 });
    drag(-4000, 4000);
    expect(angles()).toEqual({ x: 0, y: -55 });
  });

  it('leaves the controls alone: a press on one, or a click that hardly moves, never turns the board', () => {
    const { stage, button, drag, angles } = setup();
    for (const control of [stage.querySelector('#knob')!, stage.querySelector('#above')!, button('3d')]) {
      drag(80, 40, control);
      expect(angles()).toEqual(REST);
    }
    drag(2, 2);
    expect(angles()).toEqual(REST);
    stage.querySelector('#knob')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(stage.classList.contains('is-turning')).toBe(false);
  });

  it('ends the turn when the pointer is let go', () => {
    const { stage, send, angles } = setup();
    send('pointerdown', 100, 100, { buttons: 1 });
    send('pointermove', 150, 100, { buttons: 1 });
    expect(stage.classList.contains('is-turning')).toBe(true);
    send('pointerup', 150, 100);
    expect(stage.classList.contains('is-turning')).toBe(false);
    send('pointermove', 300, 100, { buttons: 1 });
    expect(angles()).toEqual({ x: 24, y: 9 });
  });

  it('a finger that turns out to scroll the page leaves the board as it was', () => {
    const { stage, button, send, drag, angles } = setup();
    const swipe = (): void => {
      send('pointerdown', 100, 100, { buttons: 1, pointerType: 'touch' });
      send('pointermove', 100, 85, { buttons: 1, pointerType: 'touch' });
      send('pointercancel', 100, 85, { pointerType: 'touch' }); // the browser takes over
    };
    swipe();
    swipe();
    expect(angles()).toEqual(REST);
    expect(stage.classList.contains('is-turning')).toBe(false);
    expect(button('reset').hidden).toBe(true);
    drag(50, 0);
    swipe();
    expect(angles()).toEqual({ x: 24, y: 9 });
  });

  it('does not stick to a mouse whose button was let go outside the stage', () => {
    const { stage, send, angles } = setup();
    send('pointerdown', 598, 100, { buttons: 1 });
    send('pointerleave', 601, 100, { buttons: 1 }); // out before it moved far enough to be a turn
    send('pointermove', 500, 100); // back, with no button pressed
    send('pointermove', 400, 100);
    expect(stage.classList.contains('is-turning')).toBe(false);
    frame(16);
    expect(angles().y).toBeGreaterThan(REST.y); // it only leans after the mouse again
    expect(angles().y).toBeLessThan(REST.y + 4);
  });

  it('Reset view, pressed with the keyboard, hands the focus on instead of losing it', () => {
    const { button, drag } = setup();
    drag(50, 0);
    button('reset').focus();
    button('reset').click();
    expect(document.activeElement).toBe(button('3d'));
    drag(50, 0);
    button('flat').focus();
    button('reset').click();
    expect(document.activeElement).toBe(button('flat'));
  });

  it('a finger that turns the knob or holds a button does not scroll the page away', () => {
    const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../src/ui/style.css'), 'utf8');
    // touch-action does nothing on an inline element, which an SVG group is by default.
    expect(css).toMatch(/\.z1-click,\s*\.z1-hit \{\s*display: block;[^}]*\stouch-action: none;\s*\}/);
  });
});

describe('following the mouse', () => {
  it('leans a few degrees after the mouse, once per frame, and back when it leaves', () => {
    const { send, angles } = setup();
    send('pointermove', 300, 150);
    send('pointermove', 600, 0); // the top right corner
    expect(frames.size).toBe(1);
    frame(16);
    expect(angles()).toEqual({ x: 26.5, y: -3 });
    send('pointerleave', 700, 0);
    frame(32);
    expect(angles()).toEqual(REST);
  });

  it('keeps still while the mouse is on a control: one aims at it', () => {
    const { stage, send, angles } = setup();
    for (const control of ['#knob', '#above']) send('pointermove', 600, 0, {}, stage.querySelector(control)!);
    expect(frames.size).toBe(0);
    expect(angles()).toEqual(REST);
    send('pointermove', 600, 0); // off it again
    expect(frames.size).toBe(1);
  });

  it('keeps still for a finger, under a pressed button, in the flat view and for people who asked for less motion', () => {
    const { send, button } = setup();
    send('pointermove', 600, 0, { pointerType: 'touch' });
    send('pointermove', 600, 0, { buttons: 1 });
    button('flat').click();
    send('pointermove', 600, 0);
    expect(frames.size).toBe(0);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    setup().send('pointermove', 600, 0);
    expect(frames.size).toBe(0);
  });

  it('gives it up for good on a computer that is too slow, and goes on following on a fast one', () => {
    for (const { ms, follows } of [
      { ms: 90, follows: false },
      { ms: 17, follows: true },
    ]) {
      const { send, angles } = setup();
      let now = 5000;
      for (let i = 0; i < 40; i++) {
        send('pointermove', i % 2 ? 0 : 600, 150);
        frame((now += ms));
      }
      // The slow one stays as it was then: going back at once would take a control away from under the mouse.
      expect(angles().y).toBe(follows ? -11 : -3);
      send('pointerleave', 700, 0);
      frame((now += ms));
      expect(angles()).toEqual(REST);
      send('pointermove', 600, 150);
      expect(frames.size).toBe(follows ? 1 : 0);
    }
  });

  it('does not take a mouse that rests or moves slowly for a slow computer', () => {
    const { send } = setup();
    let now = 5000;
    for (let i = 0; i < 100; i++) {
      send('pointermove', i % 2 ? 0 : 600, 150);
      frame((now += 17)); // the board leans
      frame((now += 17)); // and nothing has changed since
      expect(frames.size).toBe(0); // so the page rests too
      now += i % 10 ? 80 : 4000; // until the mouse moves again
    }
    send('pointermove', 600, 150);
    expect(frames.size).toBe(1);
  });

  it('a few long frames (the program is being compiled) do not end it', () => {
    const { send } = setup();
    let now = 5000;
    for (let i = 0; i < 100; i++) {
      send('pointermove', i % 2 ? 0 : 600, 150);
      frame((now += i % 4 ? 17 : 400));
    }
    send('pointermove', 600, 150);
    expect(frames.size).toBe(1);
  });
});

describe('the board stays inside its stage', () => {
  const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../src/ui/style.css'), 'utf8');
  const camera = /\.z1-camera \{\s*perspective: calc\(([\d.]+) \* var\(--u\)\);\s*perspective-origin: 50% ([\d.]+)%;/.exec(css)!;
  /** The perspective of style.css, in hundredths of the stage's width from the middle of the board (100 x 50). */
  const distance = Number(camera[1]) / 10; // there in board units, a thousandth each
  const originY = (Number(camera[2]) / 100) * 50 - 25;

  /** Where the corner (x, y) of the board appears, turned and made smaller the way the scene does it. */
  function project(x: number, y: number, pose: { x: number; y: number }, size: number): { x: number; y: number } {
    const [a, b] = [(pose.x * Math.PI) / 180, (pose.y * Math.PI) / 180];
    const [x1, z1] = [x * Math.cos(b), -x * Math.sin(b)]; // rotateY, then rotateX
    const [y2, z2] = [y * Math.cos(a) - z1 * Math.sin(a), y * Math.sin(a) + z1 * Math.cos(a)];
    const k = distance / (distance - z2 * size);
    return { x: x1 * size * k, y: originY + (y2 * size - originY) * k };
  }

  it('is made smaller as it turns, just enough to keep every corner in the picture', () => {
    for (let x = 0; x <= 62.5; x += 2.5) {
      for (let y = -59; y <= 59; y += 2) {
        const size = fittingSize({ x, y });
        expect(size).toBeGreaterThan(0.5);
        expect(size).toBeLessThanOrEqual(1);
        const corners = [-50, 50].flatMap((cx) => [-25, 25].map((cy) => project(cx, cy, { x, y }, size)));
        for (const at of corners) {
          expect(Math.abs(at.x), `x at ${x}/${y}`).toBeLessThanOrEqual(50.01);
          expect(Math.abs(at.y), `y at ${x}/${y}`).toBeLessThanOrEqual(25.51);
        }
        if (size < 1) {
          const nearest = Math.max(...corners.flatMap((at) => [Math.abs(at.x) / 50, Math.abs(at.y) / 25.5]));
          expect(nearest, `as large as fits at ${x}/${y}`).toBeCloseTo(1, 3);
        }
      }
    }
    expect(fittingSize({ x: 0, y: 0 })).toBe(1);
  });
});

describe('the board unit', () => {
  it('is set in pixels in a browser without container units (Safari 15), and follows the width of the stage', () => {
    let resized = (): void => {};
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('CSS', { supports: (property: string, value: string) => !(property === 'width' && value === '1cqw') });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = observe;
        disconnect = disconnect;
        constructor(callback: () => void) {
          resized = callback;
        }
      },
    );
    const { stage, scene } = setup();
    const inner = stage.querySelector<HTMLElement>('.z1-scene')!;
    expect(observe).toHaveBeenCalledWith(inner);
    const width = vi.spyOn(inner, 'clientWidth', 'get').mockReturnValue(650);
    resized();
    expect(inner.style.getPropertyValue('--u')).toBe('0.65px');
    width.mockReturnValue(320);
    resized();
    expect(inner.style.getPropertyValue('--u')).toBe('0.32px');
    scene.destroy();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('is left to style.css everywhere else', () => {
    vi.stubGlobal('CSS', { supports: () => true });
    expect(setup().stage.querySelector<HTMLElement>('.z1-scene')!.style.getPropertyValue('--u')).toBe('');
    const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../src/ui/style.css'), 'utf8');
    expect(css.match(/\d(cqw|cqh|cqi|cqb|cqmin|cqmax)\b/g), 'only --u is in container units').toHaveLength(1);
  });
});

describe('destroy', () => {
  it('removes the listeners and the pending frame', () => {
    const { stage, scene, send, drag, angles } = setup();
    send('pointermove', 600, 0);
    expect(frames.size).toBe(1);
    scene.destroy();
    expect(frames.size).toBe(0);
    expect(stage.dataset.view).toBeUndefined();
    drag(80, 0);
    expect(angles()).toEqual(REST);
  });
});
