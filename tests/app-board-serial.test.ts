// @vitest-environment happy-dom
/**
 * The real board in the app (docs/UPLOAD.md §7): the Serial Monitor tab with a board on the
 * (fake) USB cable, next to a running simulation: whose values show where, which source Run and
 * Upload turn to, the dot on the hidden tab, the port shared with Upload, the review frame.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TICK_COST_MS, settle } from './helpers';
import { VirtualClock } from '../src/runtime/clock';
import { createZero1Board } from '../src/zero1';
import { mountApp, type App } from '../src/ui/app';
import { CODE_STORAGE_KEY } from '../src/ui/editor';
import type { InstallUploadButtonOptions, UploadPayload } from '../src/upload';
import { FakeBoardPort, FakeSerial } from './fakes/upload/fake-serial';

const fake = vi.hoisted(() => ({ upload: null as unknown }));

// The real upload button (hidden behind "no toolchain"), with its options recorded.
vi.mock('../src/upload', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/upload')>();
  return {
    ...original,
    installUploadButton: (options: InstallUploadButtonOptions) => {
      fake.upload = options;
      return original.installUploadButton({ ...options, detect: async () => ({ ok: false, reason: 'no-toolchain', message: '' }) });
    },
  };
});

/** Prints a value of its own: the pot of the simulated board. */
const SKETCH = 'void setup() {\n  Serial.begin(57600);\n}\n\nvoid loop() {\n  Serial.print("Pot: ");\n  Serial.println(analogRead(A0));\n  delay(200);\n}\n';
const SILENT = 'void setup() {\n  pinMode(A1, OUTPUT);\n}\n\nvoid loop() {\n  delay(10);\n}\n';
const READS = 'void setup() {\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  delay(10);\n}\n';

/** Lets the event loop run now and then: a sketch without an end must not starve the test's own timers. */
class SteppingClock extends VirtualClock {
  private ticks = 0;
  override async yield(): Promise<void> {
    await super.yield();
    if (++this.ticks % 200 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

let app: App | null = null;
let serial: FakeSerial;
let port: FakeBoardPort;
let root: HTMLElement;

function start(code = SKETCH): void {
  localStorage.setItem(CODE_STORAGE_KEY, code);
  root = document.createElement('div');
  document.body.appendChild(root);
  const clock = new SteppingClock({ yieldCostMs: TICK_COST_MS });
  app = mountApp(root, createZero1Board(clock), clock);
}

const slot = (name: string): HTMLElement => root.querySelector<HTMLElement>(`[data-slot="${name}"]`)!;
const role = <T extends HTMLElement>(name: string): T => slot('panel-serial').querySelector<T>(`[data-role="${name}"]`)!;
const source = (): string => slot('panel-serial').dataset.source ?? role('source').closest<HTMLElement>('[data-source]')!.dataset.source!;
const line = (): string => role('link').dataset.line!;
const lineIs = (state: string): Promise<void> => vi.waitFor(() => expect(line()).toBe(state), { timeout: 3000 });
const boardText = (): string => role('board-output').textContent ?? '';
const upload = (): InstallUploadButtonOptions => fake.upload as InstallUploadButtonOptions;

async function openRealBoard(): Promise<void> {
  slot('tab-serial').click();
  role('source-board').click();
  if (serial.granted.length === 0) role('link-action').click();
  await lineIs('connected');
}

beforeEach(() => {
  serial = new FakeSerial();
  port = new FakeBoardPort();
  serial.choice = port;
  Object.defineProperty(navigator, 'serial', { value: serial, configurable: true });
});
afterEach(async () => {
  app?.destroy();
  app = null;
  await settle();
  Reflect.deleteProperty(navigator, 'serial');
  document.body.innerHTML = '';
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('the Serial Monitor tab with a real board', () => {
  it('shows the values of the real board, not the simulation\'s, at the speed of the program', async () => {
    start();
    await openRealBoard();
    expect(port.opens).toEqual([57600]); // Serial.begin(57600) of the program in the editor
    port.print('Pot: 873\r\nPot: 874\r\n');
    await vi.waitFor(() => expect(boardText()).toContain('Pot: 874'));
    expect(role('board-output').hidden).toBe(false);
    expect(role('output').hidden).toBe(true);
    expect(role('output').textContent).not.toContain('873');
  });

  it('Run shows the simulation, but does not take the monitor away from a board that is being read', async () => {
    start();
    slot('tab-serial').click();
    role('source-board').click(); // looked at, nothing connected
    slot('run').click();
    await settle();
    expect(source()).toBe('simulation');
    slot('run').click(); // stop
    await settle();

    await openRealBoard();
    slot('run').click();
    await settle();
    expect(source()).toBe('board');
    expect(line()).toBe('connected');
  });

  it('Run from another tab turns the monitor to the simulation, also when the board is connected', async () => {
    start(READS);
    await openRealBoard();
    slot('tab-code').click();
    slot('run').click();
    await settle();
    slot('tab-serial').click();
    expect(source()).toBe('simulation');
    role<HTMLInputElement>('input').value = 'x';
    role('form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await settle();
    expect(port.received).toBe(''); // the typed text is for the sketch that was just started
    role('source-board').click();
    expect(line()).toBe('connected'); // the board is one click away
  });

  it('text of the real board marks the hidden tab; opening the tab clears the mark', async () => {
    start(SILENT);
    await openRealBoard();
    slot('tab-code').click();
    expect(line()).toBe('connected'); // the line stays up
    port.print('Pot: 1\n');
    await vi.waitFor(() => expect(slot('tab-serial').classList.contains('has-activity')).toBe(true));
    slot('tab-serial').click();
    expect(slot('tab-serial').classList.contains('has-activity')).toBe(false);
    expect(boardText()).toContain('Pot: 1');
  });

  it('"Arduino IDE" lets go of the board: the IDE cannot upload to a port this page holds', async () => {
    start();
    await openRealBoard();
    slot('tab-code').click();
    slot('ide').click();
    await vi.waitFor(() => expect(port.open_).toBe(false));
    root.querySelector<HTMLDialogElement>('dialog.z1-ide')!.close();
    slot('tab-serial').click();
    await settle();
    expect(line()).toBe('off');
    expect(role('link-text').textContent).toContain('the Arduino IDE can use the board now');
    role('link-action').click();
    await vi.waitFor(() => expect(line()).toBe('connected'));
  });

  it('typed text goes to the real board', async () => {
    start(SILENT);
    await openRealBoard();
    role<HTMLInputElement>('input').value = 'on';
    role('form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await vi.waitFor(() => expect(port.received).toBe('on\n'));
  });
});

describe('Upload and the Serial Monitor share the board', () => {
  it('both use the same ports; the payload says whether the sketch prints', () => {
    start(READS);
    expect(upload().ports?.serial).toBe(serial);
    expect((upload().getSketch() as UploadPayload).prints).toBe(true);
    app!.destroy();
    document.body.innerHTML = '';
    start(SILENT);
    expect((upload().getSketch() as UploadPayload).prints).toBe(false);
  });

  it('an upload borrows the port; afterwards the monitor shows the real board at the new sketch\'s speed', async () => {
    start(SILENT);
    await openRealBoard();
    role('source-simulation').click();
    const monitor = upload().monitor!;
    await monitor.lend();
    expect(port.open_).toBe(false);
    monitor.takeBack(port, { code: SKETCH, kind: 'code', prints: true });
    expect(source()).toBe('board');
    await lineIs('connected');
    expect(port.opens).toEqual([9600, 57600]);
  });

  it('with another tab open the port stays free until "Open the Serial Monitor"', async () => {
    serial.granted.push(port);
    start(READS);
    const monitor = upload().monitor!;
    await monitor.lend();
    monitor.takeBack(port, { code: READS, kind: 'code', prints: true });
    await settle();
    expect(port.opens).toEqual([]);
    monitor.open();
    expect(slot('tab-serial').getAttribute('aria-selected')).toBe('true');
    await lineIs('connected');
    expect(port.opens).toEqual([9600]);
  });

  it('a failed upload, or a sketch that prints nothing, does not change what the monitor shows', async () => {
    start(READS);
    const monitor = upload().monitor!;
    await monitor.lend();
    monitor.takeBack(null, { code: READS, kind: 'code', prints: true });
    expect(source()).toBe('simulation');
    await monitor.lend();
    monitor.takeBack(port, { code: SILENT, kind: 'code', prints: false });
    expect(source()).toBe('simulation');
    expect(port.opens).toEqual([]);
  });
});

it('leaving the app closes the port', async () => {
  start(SILENT);
  await openRealBoard();
  app!.destroy();
  app = null;
  await vi.waitFor(() => expect(port.open_).toBe(false));
  expect(serial.listenerCount()).toBe(0);
});

it('the teacher\'s review frame has no real board', () => {
  Object.defineProperty(window, 'origin', { value: 'null', configurable: true });
  location.hash = '#review';
  try {
    start(SILENT);
    expect(role('source').hidden).toBe(true);
    expect(serial.listenerCount()).toBe(0);
  } finally {
    location.hash = '';
    Object.defineProperty(window, 'origin', { value: new URL(location.href).origin, configurable: true });
  }
});
