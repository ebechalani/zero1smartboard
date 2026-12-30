// @vitest-environment happy-dom
/**
 * The Serial Monitor's two sources (src/ui/serial-monitor.ts, docs/UPLOAD.md §7): the switch
 * Simulation | Real board, each with its own output, the row that connects the real board, sending
 * to the one that is shown, the speed, unreadable characters, and long or fast output. The line to
 * the board is a fake here (tests/board-serial.test.ts checks the real one).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PYTHON_RUN_WORDS } from '../src/ui/modes/python-mode';
import { BOARD_TEXT, MAX_LINE_CHARS, SKETCH_SERIAL_WORDS, createSerialMonitor, usesSerial, type SerialMonitor, type SerialMonitorOptions } from '../src/ui/serial-monitor';
import type { BoardLine, BoardLineListener, BoardLineState } from '../src/upload/serial/board-serial';

class FakeLine implements BoardLine {
  unsupported = '';
  state: BoardLineState = 'off';
  problem = '';
  baud = 9600;
  baudSettled = false;
  readonly calls: string[] = [];
  readonly sent: string[] = [];
  listener: BoardLineListener | null = null;
  setListener(listener: BoardLineListener | null): void {
    this.listener = listener;
  }
  watch(on: boolean): void {
    this.calls.push(`watch:${on}`);
  }
  async connect(options: { otherBoard?: boolean } = {}): Promise<boolean> {
    this.calls.push(options.otherBoard ? 'connect:other' : 'connect');
    return true;
  }
  async disconnect(): Promise<void> {
    this.calls.push('disconnect');
    this.become('off');
  }
  setBaud(baud: number, settled = true): void {
    this.calls.push(`baud:${baud}${settled ? '' : '?'}`);
    this.baud = baud;
    this.baudSettled ||= settled;
    this.listener?.onChange();
  }
  async send(text: string): Promise<boolean> {
    this.sent.push(text);
    return true;
  }
  /** The line changes state by itself. */
  become(state: BoardLineState, problem = ''): void {
    this.state = state;
    this.problem = problem;
    this.listener?.onChange();
  }
  print(text: string): void {
    this.listener?.onText(text);
  }
}

let line: FakeLine;
let sent: string[];
let container: HTMLElement;
let monitor: SerialMonitor;

function mount(options: Partial<SerialMonitorOptions> = {}): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  line = new FakeLine();
  sent = [];
  monitor = createSerialMonitor(container, { onSend: (t) => sent.push(t), board: line, ...options });
}

const role = <T extends HTMLElement = HTMLElement>(name: string): T => container.querySelector<T>(`[data-role="${name}"]`)!;
const show = (source: 'simulation' | 'board'): void => role(`source-${source}`).click();
const pressed = (): string[] => ['simulation', 'board'].filter((s) => role(`source-${s}`).getAttribute('aria-pressed') === 'true');
const flush = (): void => void vi.advanceTimersByTime(100);

beforeEach(() => {
  vi.useFakeTimers();
  mount();
});
afterEach(() => {
  monitor.destroy();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the switch Simulation | Real board', () => {
  it('starts with the simulation; each source has its own output', () => {
    expect([monitor.source(), pressed()]).toEqual(['simulation', ['simulation']]);
    expect([role('output').hidden, role('board-output').hidden, role('link').hidden]).toEqual([false, true, true]);
    monitor.append('simulated 512\n');
    show('board');
    expect([monitor.source(), pressed()]).toEqual(['board', ['board']]);
    expect([role('output').hidden, role('board-output').hidden, role('link').hidden, role('baud').hidden]).toEqual([true, false, false, true]);
    line.become('connected');
    line.print('real 345\r\nreal 346\r\n');
    flush();
    monitor.append('simulated 513\n');
    expect(role('board-output').textContent).toContain('real 345');
    expect(role('board-output').textContent).not.toContain('simulated');
    expect(monitor.getBoardText()).toBe('real 345\nreal 346\n');
    expect(monitor.getText()).toBe('simulated 512\nsimulated 513\n'); // what pythonize() and the tests read: the simulation only
  });

  it('marks the source that printed while the other one is shown', () => {
    show('board');
    monitor.append('x');
    expect(role('source-simulation').classList.contains('has-new')).toBe(true);
    show('simulation');
    expect(role('source-simulation').classList.contains('has-new')).toBe(false);
    line.become('connected');
    line.print('y');
    flush();
    expect(role('source-board').classList.contains('has-new')).toBe(true);
    show('board');
    expect(role('source-board').classList.contains('has-new')).toBe(false);
  });

  it('is not there without a real board (the review frame): the monitor is the simulation\'s', () => {
    monitor.destroy();
    mount({ board: null });
    expect(role('source').hidden).toBe(true);
    monitor.showSource('board');
    expect(monitor.source()).toBe('simulation');
  });

  it('the real board connects only while its output is on screen', () => {
    monitor.setVisible(true);
    show('board');
    show('simulation');
    show('board');
    monitor.setVisible(false);
    expect(line.calls.filter((c) => c.startsWith('watch'))).toEqual(['watch:false', 'watch:true', 'watch:false', 'watch:true', 'watch:false']);
  });

  it('tells the app when the real board prints, once per batch', () => {
    monitor.destroy();
    const onBoardText = vi.fn();
    mount({ onBoardText });
    line.become('connected');
    line.print('a');
    line.print('b\n');
    expect(onBoardText).not.toHaveBeenCalled();
    flush();
    expect(onBoardText).toHaveBeenCalledTimes(1);
  });
});

describe('connecting the real board', () => {
  beforeEach(() => show('board'));

  it('says what to do while it is off, and connects with one click', () => {
    expect(role('link-text').textContent).toBe(BOARD_TEXT.off);
    expect(role('link-action').textContent).toBe(BOARD_TEXT.connect);
    const steps = Array.from(role('board-hint').querySelectorAll('li'), (li) => li.textContent);
    expect(steps).toHaveLength(3);
    expect(steps[1]).toContain('Close the Serial Monitor of the Arduino IDE');
    role('link-action').click();
    expect(line.calls).toContain('connect');
  });

  it('follows the line: connecting, connected, uploading, unplugged, failed', () => {
    const row = (): string[] => [role('link').dataset.line!, role('link-text').textContent!, role('link-action').hidden ? '' : role('link-action').textContent!];
    line.become('connecting');
    expect(row()).toEqual(['connecting', BOARD_TEXT.connecting, BOARD_TEXT.cancel]);
    line.become('connected');
    expect(row()).toEqual(['connected', BOARD_TEXT.connected, BOARD_TEXT.disconnect]);
    line.become('uploading');
    expect(row()).toEqual(['uploading', BOARD_TEXT.uploading, '']);
    line.become('unplugged');
    expect(row()).toEqual(['unplugged', BOARD_TEXT.unplugged, BOARD_TEXT.connect]);
    line.become('failed', 'The port is used by another program.');
    expect(row()).toEqual(['failed', 'The port is used by another program.', BOARD_TEXT.again]);
    line.become('off', 'No board chosen.');
    expect(row()).toEqual(['off', 'No board chosen.', BOARD_TEXT.connect]);
  });

  it('Disconnect and Cancel end the line', () => {
    line.become('connecting');
    role('link-action').click();
    line.become('connected');
    role('link-action').click();
    expect(line.calls.filter((c) => c === 'disconnect')).toHaveLength(2);
  });

  it('connected but silent: what the sketch needs, and the way to another board', () => {
    line.become('connected');
    expect(role('board-hint').textContent).toContain('Serial.begin(9600);');
    expect(role('board-hint').textContent).toContain('Press Upload');
    role('other-board').click();
    expect(line.calls).toContain('connect:other');
    line.print('data\n');
    flush();
    expect(role('board-hint').hidden).toBe(true);
  });

  it('the card and the tip about the speed speak of what prints in each mode', () => {
    line.setBaud(115200);
    line.become('connected');
    expect(role('board-hint').textContent).toContain('Serial.begin(115200); in setup(), with the same number as above, and Serial.println(…);');
    expect(role('garbled').textContent).toBe(SKETCH_SERIAL_WORDS.garbled);
    monitor.setWords(PYTHON_RUN_WORDS.serial!);
    expect(role('board-hint').textContent).toContain('must print, for example print("Hello"), and the speed above must be 9600 baud.');
    expect([role('board-hint').textContent, role('garbled').textContent].join()).not.toContain('Serial.');
    expect(role('garbled').textContent).toContain('9600 baud');
    monitor.setWords(SKETCH_SERIAL_WORDS);
    expect(role('board-hint').textContent).toContain('Serial.begin(115200);');
  });

  it('the way to another board stays when there is text on screen: after a failure and after Disconnect', () => {
    const others = (): HTMLElement[] => Array.from(container.querySelectorAll<HTMLElement>('[data-role="other-board"]')).filter((b) => !b.closest('[hidden]'));
    line.become('connected');
    line.print('data of the wrong board\n');
    flush();
    expect(others()).toHaveLength(0); // it reads: Disconnect comes first
    line.become('failed', 'The port is used by another program.');
    expect(others().map((b) => b.textContent)).toEqual([BOARD_TEXT.other]);
    others()[0]!.click();
    expect(line.calls.at(-1)).toBe('connect:other');
    line.become('off');
    expect(others()).toHaveLength(1);
    role('clear').click();
    line.become('failed', 'The port is used by another program.');
    expect(others()).toHaveLength(1); // never twice
  });

  it('a new start and a pulled cable are marked in the output', () => {
    line.become('connected');
    line.print('one\ntwo');
    line.become('unplugged');
    line.become('connecting');
    line.become('connected');
    line.print('one\n');
    flush();
    expect(monitor.getBoardText()).toBe('one\ntwo\n— the board was unplugged —\n— connected: the sketch on the board starts again —\none\n');
  });

  it('a browser that cannot: says why, without buttons', () => {
    line.unsupported = 'Open this page in Google Chrome.';
    line.become('off');
    expect(role('link-text').textContent).toBe('Open this page in Google Chrome.');
    expect([role('link-action').hidden, role('board-baud').hidden, role<HTMLInputElement>('input').disabled]).toEqual([true, true, true]);
    show('simulation');
    expect(role<HTMLInputElement>('input').disabled).toBe(false);
  });
});

describe('sending', () => {
  const type = (text: string): void => {
    role<HTMLInputElement>('input').value = text;
    role('form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  };

  it('goes to the source that is shown, with the chosen line ending, and is echoed there', () => {
    type('sim');
    show('board');
    line.become('connected');
    line.print('Type on or off\n');
    monitor.setLineEnding('both');
    type('on');
    expect(sent).toEqual(['sim\n']);
    expect(line.sent).toEqual(['on\r\n']);
    expect(monitor.getBoardText()).toBe('Type on or off\n› on\n');
    expect(monitor.getText()).toBe('› sim\n');
  });

  it('is off until the real board is connected', () => {
    show('board');
    const input = role<HTMLInputElement>('input');
    expect([input.disabled, role<HTMLButtonElement>('send').disabled, input.placeholder]).toEqual([true, true, 'Connect the board to send it text']);
    monitor.send();
    expect(line.sent).toEqual([]);
    line.become('connected');
    expect([input.disabled, input.placeholder, input.getAttribute('aria-label')]).toEqual([false, 'Type text to send to the board and press Enter', 'Text to send to the real board']);
    line.become('unplugged');
    expect(input.disabled).toBe(true);
    show('simulation');
    expect([input.disabled, input.placeholder]).toEqual([false, 'Type text to send to the sketch and press Enter']);
  });
});

describe('the speed of the real board', () => {
  it('starts with the program\'s Serial.begin(), until the student or an upload decides it', () => {
    monitor.destroy();
    let baud = 57600;
    mount({ programBaud: () => baud });
    show('board');
    expect(line.calls).toContain('baud:57600?');
    expect(role<HTMLSelectElement>('board-baud').value).toBe('57600');
    const select = role<HTMLSelectElement>('board-baud');
    select.value = '115200';
    select.dispatchEvent(new Event('change'));
    expect(line.calls).toContain('baud:115200');
    baud = 9600;
    show('simulation');
    show('board');
    expect(select.value).toBe('115200');
  });

  it('follows the program that was written since, when the tab is opened again; a program without a speed changes nothing', () => {
    monitor.destroy();
    let baud: number | null = 9600;
    mount({ programBaud: () => baud });
    show('board');
    monitor.setVisible(true);
    monitor.setVisible(false); // the student writes another program
    baud = 115200;
    monitor.setVisible(true);
    expect(line.calls.slice(-2)).toEqual(['baud:115200?', 'watch:true']); // before it connects
    baud = null;
    monitor.setVisible(false);
    monitor.setVisible(true);
    expect(line.baud).toBe(115200);
    line.become('connected');
    baud = 300;
    monitor.setVisible(false);
    monitor.setVisible(true);
    expect(line.baud).toBe(115200); // a line that is up stays as it is
  });

  it('lists an unusual speed too', () => {
    line.setBaud(12345);
    expect(Array.from(role<HTMLSelectElement>('board-baud').options, (o) => o.value)).toContain('12345');
    expect(role<HTMLSelectElement>('board-baud').value).toBe('12345');
    line.setBaud(14400); // and the next one
    expect(role<HTMLSelectElement>('board-baud').value).toBe('14400');
  });

  it('unreadable characters bring the tip about the speed, readable ones take it away', () => {
    show('board');
    line.become('connected');
    line.print('\uFFFD\uFFFDx\uFFFD\u0001\uFFFD\uFFFD\u0002'.repeat(8));
    flush();
    expect(role('garbled').hidden).toBe(false);
    expect(monitor.getBoardText()).not.toContain('\u0001'); // control characters show as unreadable
    line.print('Light: 512\n'.repeat(100));
    flush();
    expect(role('garbled').hidden).toBe(true);
    line.print('25 °C, é, ✓, tab\tand so on\n'.repeat(10));
    flush();
    expect(role('garbled').hidden).toBe(true);
  });
});

describe('fast and endless output', () => {
  beforeEach(() => {
    show('board');
    line.become('connected');
  });

  it('thousands of lines come in batches and only the last ones stay', () => {
    monitor.destroy();
    mount({ maxLines: 100 });
    show('board');
    line.become('connected');
    for (let i = 0; i < 5000; i++) line.print(`${i}\n`);
    expect(role('board-output').querySelectorAll('.z1-serial-line').length).toBe(1);
    flush();
    expect(role('board-output').querySelectorAll('.z1-serial-line').length).toBeLessThanOrEqual(100);
    expect(monitor.getBoardText()).toMatch(/4998\n4999\n$/);
  });

  it('a line without an end is cut for the page, not in the text', () => {
    const endless = 'x'.repeat(MAX_LINE_CHARS * 2 + 10);
    line.print(endless);
    flush();
    line.print('yz\nnext');
    flush();
    expect(role('board-output').querySelectorAll('.z1-serial-line').length).toBe(4);
    expect(monitor.getBoardText()).toBe(`${endless}yz\nnext`);
  });

  it('Clear empties the output that is shown', () => {
    monitor.append('sim\n');
    line.print('real\n');
    role('clear').click();
    expect([monitor.getBoardText(), monitor.getText()]).toEqual(['', 'sim\n']);
    expect(role('board-hint').hidden).toBe(false);
    show('simulation');
    role('clear').click();
    expect(monitor.getText()).toBe('');
  });
});

it('usesSerial(): the sketch opens the serial line', () => {
  expect(usesSerial('void setup() { Serial.begin(9600); }')).toBe(true);
  expect(usesSerial('void setup() { pinMode(13, OUTPUT); }')).toBe(false);
});
