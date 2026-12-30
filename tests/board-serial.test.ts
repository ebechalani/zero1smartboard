/**
 * The Serial Monitor's line to the real board (src/upload/serial/board-serial.ts) and the ports it
 * shares with Upload (board-ports.ts): connecting with and without the chooser, the reset that
 * makes setup() visible, text in pieces, sending, speeds, a pulled cable, the port lent to an
 * upload, errors; and, against the real Optiboot in the avr8js emulator, a compiled sketch's own
 * Serial output, as on a board.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BoardPorts, LAST_PORT_KEY, noSerialReason, type PortStorage } from '../src/upload/serial/board-ports';
import { BoardSerial, LEFT_FREE, NO_BOARD_CHOSEN, NO_SERIAL_TEXT, type BoardSerialOptions } from '../src/upload/serial/board-serial';
import { BLOCKED_TEXT } from '../src/upload/serial/errors';
import type { WebSerialLike } from '../src/upload/serial/webserial';
import { FakeBoardPort, FakeSerial } from './fakes/upload/fake-serial';
import { RealtimeSimSerialPort } from './fakes/upload/realtime-webserial';
import { fixture, newOptibootUno, readText } from './fakes/upload/scenario';
import { uploadWithWebSerial } from '../src/upload/serial/webserial';

function memoryStorage(): PortStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

interface Rig {
  serial: FakeSerial;
  port: FakeBoardPort;
  line: BoardSerial;
  storage: ReturnType<typeof memoryStorage>;
  text(): string;
  /** Every state the line went through, once per change. */
  states: string[];
}

const lines: BoardSerial[] = [];

function rig(options: Omit<BoardSerialOptions, 'ports'> & { granted?: boolean } = {}): Rig {
  const serial = new FakeSerial();
  const port = new FakeBoardPort();
  serial.choice = port;
  if (options.granted) serial.granted.push(port);
  const storage = memoryStorage();
  const line = new BoardSerial({ ports: new BoardPorts({ serial, storage }), noSerial: null, ...options });
  lines.push(line);
  let text = '';
  const states: string[] = [];
  line.setListener({
    onText: (t) => (text += t),
    onChange: () => {
      if (states.at(-1) !== line.state) states.push(line.state);
    },
  });
  return { serial, port, line, storage, text: () => text, states };
}

/** Lets `ms` of fake time pass, with every promise in between. */
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  for (const line of lines.splice(0)) line.dispose();
  if (vi.isFakeTimers()) await pass(1000);
  vi.useRealTimers();
});

describe('connecting', () => {
  it('Connect opens the chooser once, resets the board and shows what the sketch prints from its start', async () => {
    const { serial, port, line, text, states, storage } = rig();
    port.onReset = () => setTimeout(() => port.print('Hello from setup()\r\n'), 1000); // the bootloader waits a second
    const connected = line.connect();
    await pass(10);
    port.print('the end of an old line'); // still the sketch from before the reset
    await pass(500);
    expect(await connected).toBe(true);
    expect(line.state).toBe('connected');
    expect(serial.choosers).toBe(1);
    expect(port.opens).toEqual([9600]);
    expect(port.resets).toBe(1);
    await pass(1000);
    expect(text()).toBe('Hello from setup()\r\n');
    expect(states).toEqual(['connecting', 'connected']);
    expect(storage.map.get(LAST_PORT_KEY)).toBe('{"vid":1027,"pid":24577}'); // Upload goes to this board too, without a chooser
  });

  it('a board chosen before needs no chooser: looking at the real board is enough', async () => {
    const { serial, port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    expect(line.state).toBe('connected');
    expect(serial.choosers).toBe(0);
    expect(port.opens).toEqual([9600]);
  });

  it('without a board chosen before, looking opens no chooser and nothing else', async () => {
    const { serial, port, line, states } = rig();
    line.watch(true);
    await pass(1000);
    expect(line.state).toBe('off');
    expect(states).toEqual([]);
    expect([serial.choosers, port.opens.length]).toEqual([0, 0]);
  });

  it('the chooser closed without a board: the line stays off, with a tip; closed at once: the browser blocks serial ports', async () => {
    const { serial, line } = rig();
    serial.choice = null;
    const slow = serial.requestPort.bind(serial);
    serial.requestPort = () => new Promise((_, reject) => setTimeout(() => slow().catch(reject), 3000)); // a person takes a while
    const answer = line.connect();
    await pass(3500);
    expect(await answer).toBe(false);
    expect([line.state, line.problem]).toEqual(['off', NO_BOARD_CHOSEN]);
    serial.requestPort = slow; // refused at once
    expect(await line.connect()).toBe(false);
    expect([line.state, line.problem]).toEqual(['failed', BLOCKED_TEXT]);
  });

  it('"Choose another board…" always opens the chooser, and closing it keeps the line that is up', async () => {
    const { serial, port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    const other = new FakeBoardPort({ usbVendorId: 0x1a86, usbProductId: 0x7523 });
    serial.choice = other;
    void line.connect({ otherBoard: true });
    await pass(1000);
    expect([line.state, port.open_, other.open_]).toEqual(['connected', false, true]);
    serial.choice = null;
    const refused = serial.requestPort.bind(serial);
    serial.requestPort = () => new Promise((_, reject) => setTimeout(() => refused().catch(reject), 3000)); // closed by hand
    void line.connect({ otherBoard: true });
    await pass(4000);
    expect([line.state, line.problem, other.open_]).toEqual(['connected', '', true]);
    serial.requestPort = refused; // refused by the browser: said, but the line stays
    void line.connect({ otherBoard: true });
    await pass(1000);
    expect([line.state, line.problem, other.open_]).toEqual(['connected', BLOCKED_TEXT, true]);
  });

  it('a port held by another program: failed, with what to do; the next Connect tries again', async () => {
    const { port, line } = rig({ granted: true });
    port.openErrors.push(new DOMException('Failed to open serial port.', 'NetworkError'));
    const first = line.connect();
    await pass(1000);
    expect(await first).toBe(false);
    expect(line.state).toBe('failed');
    expect(line.problem).toMatch(/used by another program.*Close the Arduino IDE/);
    const second = line.connect();
    await pass(1000);
    expect(await second).toBe(true);
    expect([line.state, line.problem]).toEqual(['connected', '']);
  });

  it('a port without control lines is read as it is', async () => {
    const { port, line, text } = rig({ granted: true });
    port.noSignals = true;
    line.watch(true);
    await pass(1000);
    expect(line.state).toBe('connected');
    port.print('still here\n');
    await pass(1);
    expect(text()).toBe('still here\n');
  });

  it('a browser without Web Serial says so and never tries', async () => {
    const line = new BoardSerial({ ports: new BoardPorts({ serial: null, storage: null }), noSerial: 'no-serial' });
    lines.push(line);
    expect(line.unsupported).toBe(NO_SERIAL_TEXT['no-serial']);
    line.watch(true);
    expect(await line.connect()).toBe(false);
    expect(line.state).toBe('off');
    expect(noSerialReason(null)).toBe('no-serial');
    expect(noSerialReason(new FakeSerial(), true)).toBe('no-serial'); // Android: Bluetooth only
    expect(noSerialReason(new FakeSerial(), false)).toBeNull();
  });
});

describe('reading and writing', () => {
  async function connected(): Promise<Rig> {
    const r = rig({ granted: true });
    r.line.watch(true);
    await pass(1000);
    expect(r.line.state).toBe('connected');
    return r;
  }

  it('puts characters cut between two pieces together again', async () => {
    const { port, text } = await connected();
    const bytes = new TextEncoder().encode('24.0 °C\n');
    port.print(bytes.slice(0, 6)); // the first half of the degree sign
    await pass(1);
    port.print(bytes.slice(6));
    await pass(1);
    expect(text()).toBe('24.0 °C\n');
  });

  it('sends text to the board, in order; nothing without a line', async () => {
    const { port, line } = await connected();
    expect(await Promise.all([line.send('on\n'), line.send('off\n')])).toEqual([true, true]);
    expect(port.received).toBe('on\noff\n');
    await line.disconnect();
    expect(await line.send('late\n')).toBe(false);
    expect(port.received).toBe('on\noff\n');
  });

  it('another speed opens the port again at that speed', async () => {
    const { port, line, text } = await connected();
    line.setBaud(115200);
    expect(line.state).toBe('connecting');
    await pass(1000);
    expect([line.state, line.baudSettled]).toEqual(['connected', true]);
    expect(port.opens).toEqual([9600, 115200]);
    expect(port.resets).toBe(2);
    port.print('fast\n');
    await pass(1);
    expect(text()).toBe('fast\n');
  });

  it('the program in the editor only suggests the speed', async () => {
    const { port, line } = rig({ granted: true });
    line.setBaud(57600, false);
    expect(line.baudSettled).toBe(false);
    line.watch(true);
    await pass(1000);
    expect(port.opens).toEqual([57600]);
  });

  it('Disconnect closes the port, and nothing connects by itself any more', async () => {
    const { serial, port, line } = await connected();
    await line.disconnect();
    expect([line.state, port.open_]).toEqual(['off', false]);
    line.watch(false);
    line.watch(true);
    const again = serial.plugIn(port);
    await pass(3000);
    expect([line.state, port.opens.length, again.opens.length]).toEqual(['off', 1, 0]);
    void line.connect(); // but Connect does
    await pass(1000);
    expect(line.state).toBe('connected');
  });

  it('Disconnect while the port is still opening stops it, and the port is closed when it opens after all', async () => {
    const { port, line } = rig({ granted: true });
    let opens!: () => void;
    port.openGate = new Promise((resolve) => (opens = resolve));
    line.watch(true);
    await pass(10);
    expect(line.state).toBe('connecting');
    const ended = line.disconnect();
    expect(line.state).toBe('off');
    opens();
    await pass(1000);
    await ended;
    expect([line.state, port.open_, port.closes]).toEqual(['off', false, 1]);
  });

  it('another speed, or Connect again, while the port is still opening waits for it', async () => {
    const { port, line } = rig({ granted: true });
    let opens!: () => void;
    port.openGate = new Promise((resolve) => (opens = resolve));
    line.watch(true);
    await pass(10);
    line.setBaud(115200);
    await pass(100);
    expect([line.state, line.problem]).toEqual(['connecting', '']);
    opens();
    await pass(1000);
    expect([line.state, line.problem]).toEqual(['connected', '']);
    expect(port.opens).toEqual([9600, 115200]);
    expect(port.closes).toBe(1);
  });

  it('what the browser reports as unreadable counts as unreadable text (the tip about the speed needs it)', async () => {
    const { port, text } = await connected();
    port.print('ab');
    await pass(1);
    port.garble();
    await pass(1);
    port.garble('ParityError');
    await pass(1);
    port.garble('BreakError'); // the board starts again: nothing was sent
    await pass(1);
    port.print('cd');
    await pass(1);
    expect(text()).toBe('ab\uFFFD\uFFFDcd');
  });

  it('nothing but breaks counts as unreadable too: a line that is much too fast sees nothing else', async () => {
    const { port, text } = await connected();
    const breaks = async (n: number): Promise<void> => {
      for (let i = 0; i < n; i++) {
        port.garble('BreakError');
        await pass(1);
      }
    };
    await breaks(3);
    expect(text()).toBe(''); // a loose plug, say
    await breaks(3);
    expect(text()).toBe('\uFFFD'.repeat(24)); // the browser makes one or two out of a line of text: the tip must not take 24 lines
    port.print('ab');
    await pass(1);
    await breaks(3); // among readable text they mean nothing again
    expect(text()).toBe('\uFFFD'.repeat(24) + 'ab');
  });

  it('release() leaves the board to another program until Connect, or an upload of a sketch that prints', async () => {
    const { serial, port, line } = await connected();
    line.release();
    await pass(10);
    expect([line.state, line.problem, port.open_]).toEqual(['off', LEFT_FREE, false]);
    line.watch(false);
    line.watch(true);
    const again = serial.plugIn(port);
    await pass(3000);
    expect([line.state, again.opens.length]).toEqual(['off', 0]);
    void line.connect();
    await pass(1000);
    expect([line.state, line.problem, serial.choosers]).toEqual(['connected', '', 0]);

    again.break();
    await pass(1000);
    expect(line.state).toBe('unplugged');
    line.release(); // a board that is plugged in for the other program is left alone too
    const third = serial.plugIn(again);
    await pass(3000);
    expect([line.state, third.opens.length]).toEqual(['off', 0]);
    await line.lend();
    line.release(); // an upload is under way: it has the port
    expect(line.state).toBe('uploading');
    line.takeBack({ port: third, baud: 9600 });
    await pass(1000);
    expect([line.state, third.open_]).toEqual(['connected', true]);
  });
});

describe('the cable', () => {
  it('pulled and plugged in again: the line comes back by itself and the board starts again', async () => {
    const { serial, port, line, states, text } = rig({ granted: true });
    line.watch(true);
    await pass(6000);
    port.break();
    await pass(1000);
    expect(line.state).toBe('unplugged');
    line.watch(false); // even while the student looks at something else
    const again = serial.plugIn(port);
    again.openErrors.push(new DOMException('Failed to open serial port.', 'NetworkError')); // the system is not ready at once
    await pass(3000);
    expect(line.state).toBe('connected');
    expect(states).toEqual(['connecting', 'connected', 'unplugged', 'connecting', 'connected']);
    again.print('back\n');
    await pass(1);
    expect(text()).toBe('back\n');
  });

  it('a board plugged in while the student looks at the real board connects', async () => {
    const { serial, port, line } = rig({ granted: true });
    port.connected = false;
    line.watch(true);
    await pass(1000);
    expect(line.state).toBe('off');
    serial.plugIn(port);
    await pass(1000);
    expect(line.state).toBe('connected');
  });

  it('pulled during an upload: it says so, not "used by another program", and the line comes back with the board', async () => {
    const { serial, port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    await line.lend();
    line.watch(false);
    port.break();
    line.takeBack(null); // the upload failed
    await pass(3000);
    expect([line.state, line.problem]).toEqual(['unplugged', '']);
    const again = serial.plugIn(port);
    await pass(2000);
    expect([line.state, again.open_]).toEqual(['connected', true]);
  });

  it('pulled and plugged in again before the line notices: it goes on with the new port', async () => {
    const { serial, port, line, states } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    await line.lend();
    port.break();
    line.takeBack(null);
    const again = serial.plugIn(port); // the event comes while the line is still trying the old port
    again.openErrors.push(new DOMException('Failed to open serial port.', 'NetworkError'));
    await pass(3000);
    expect([line.state, line.problem, again.open_]).toEqual(['connected', '', true]);
    expect(states).toEqual(['connecting', 'connected', 'uploading', 'connecting', 'connected']);
  });

  const CH340 = { usbVendorId: 0x1a86, usbProductId: 0x7523 };
  it.each([
    ['the same kind', undefined],
    ['another kind', CH340],
  ])('waits for its own board while another one (%s) is plugged in', async (_, ids) => {
    const { serial, port: mine, line, storage } = rig();
    const other = new FakeBoardPort(ids);
    serial.granted.push(other);
    void line.connect({ otherBoard: true }); // `mine` is chosen
    await pass(6000);
    const remembered = storage.map.get(LAST_PORT_KEY);
    mine.break();
    await pass(5000);
    serial.plugIn(new FakeBoardPort(CH340)); // a third one, never allowed on this page, is plugged in
    await pass(5000);
    expect([line.state, other.opens.length]).toEqual(['unplugged', 0]);
    const again = serial.plugIn(mine);
    await pass(3000);
    expect([line.state, again.open_, other.opens.length]).toEqual(['connected', true, 0]);
    expect(storage.map.get(LAST_PORT_KEY)).toBe(remembered);
  });

  it('knows a board that is plugged in next to its own later on', async () => {
    const { serial, port: mine, line } = rig({ granted: true });
    const away = new FakeBoardPort();
    away.connected = false; // allowed before, but not plugged in now
    serial.granted.push(away);
    line.watch(true);
    await pass(1000);
    const other = serial.plugIn(away);
    await pass(1000);
    mine.break();
    await pass(5000);
    expect([line.state, other.opens.length]).toEqual(['unplugged', 0]);
    const again = serial.plugIn(mine);
    await pass(3000);
    expect([line.state, again.open_, other.opens.length]).toEqual(['connected', true, 0]);
    again.break();
    const third = serial.plugIn(again); // so fast that the line has not seen the break yet: still its own board
    expect(line.state).toBe('connected');
    await pass(3000);
    expect([line.state, third.open_, other.opens.length]).toEqual(['connected', true, 0]);
  });

  it.each([
    ['the same kind', undefined],
    ['another kind', CH340],
  ])('Connect after the browser forgot its pulled board asks with the chooser, and never takes the other one (%s)', async (_, ids) => {
    const { serial, port: mine, line } = rig();
    const other = new FakeBoardPort(ids);
    serial.granted.push(other);
    void line.connect({ otherBoard: true }); // `mine` is chosen
    await pass(1000);
    mine.break();
    serial.granted.splice(serial.granted.indexOf(mine), 1); // a chip without a serial number, on macOS, Linux and ChromeOS
    await pass(1000);
    expect(line.state).toBe('unplugged');
    const back = new FakeBoardPort(); // plugged in again: only the chooser has it
    serial.choice = back;
    void line.connect();
    await pass(1000);
    expect([line.state, back.open_, other.opens.length, serial.choosers]).toEqual(['connected', true, 0, 2]);
  });

  it('nor does Connect after a connection that kept breaking', async () => {
    const { serial, port, line } = rig();
    const other = new FakeBoardPort(CH340);
    serial.granted.push(other);
    void line.connect({ otherBoard: true });
    let mine = port;
    for (let i = 0; i < 4; i++) {
      await pass(1500);
      mine.break();
      if (i < 3) mine = serial.plugIn(mine);
    }
    await pass(1000);
    expect(line.state).toBe('failed');
    serial.choice = null; // the chooser is closed again
    void line.connect();
    await pass(1000);
    expect([line.state, other.opens.length, serial.choosers]).toEqual(['failed', 0, 2]);
  });

  /** The chooser is open for `ms`, then gives `serial.choice`. */
  function slowChooser(serial: FakeSerial, ms: number): void {
    const choose = serial.requestPort.bind(serial);
    serial.requestPort = () => new Promise((resolve, reject) => setTimeout(() => choose().then(resolve, reject), ms));
  }

  it('the board picked in the chooser is taken, whatever was plugged in or pulled while it was open', async () => {
    const { serial, port: mine, line } = rig();
    const away = new FakeBoardPort(CH340);
    away.connected = false; // allowed before, but not plugged in now
    serial.granted.push(away);
    void line.connect({ otherBoard: true });
    await pass(1000);
    mine.break();
    await pass(1000);
    slowChooser(serial, 6000);
    const first = line.connect();
    await pass(2000);
    const other = serial.plugIn(away);
    serial.choice = other;
    await pass(6000);
    expect([await first, line.state, other.open_]).toEqual([true, 'connected', true]);
    const second = line.connect({ otherBoard: true });
    await pass(2000);
    other.break();
    const third = new FakeBoardPort();
    serial.choice = third;
    await pass(6000);
    expect([await second, line.state, third.open_]).toEqual([true, 'connected', true]);
  });

  it('picking the board that the page has connected in the meantime does not start it again', async () => {
    const { serial, port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    port.break();
    await pass(1000);
    slowChooser(serial, 6000);
    const picked = line.connect();
    await pass(2000);
    const again = serial.plugIn(port);
    serial.choice = again;
    await pass(6000);
    expect([await picked, line.state, again.opens.length, again.resets]).toEqual([true, 'connected', 1, 1]);
  });

  it('picking the connected board once more ends what was said about the chooser', async () => {
    const { serial, port, line } = rig();
    void line.connect();
    await pass(1000);
    serial.choice = null; // the browser does not open the chooser
    await line.connect({ otherBoard: true });
    expect([line.state, line.problem]).toEqual(['connected', expect.stringContaining('did not open the list of ports')]);
    serial.choice = port;
    await line.connect({ otherBoard: true });
    expect([line.state, line.problem, port.resets]).toEqual(['connected', '', 1]);
  });

  it('Disconnect, or an upload, while the chooser is open: what is picked there comes too late', async () => {
    const { serial, port, line } = rig();
    slowChooser(serial, 3000);
    let picked = line.connect();
    await pass(1000);
    await line.disconnect();
    await pass(3000);
    expect([await picked, line.state, port.opens.length]).toEqual([false, 'off', 0]);
    picked = line.connect({ otherBoard: true });
    await pass(1000);
    await line.lend();
    await pass(3000);
    expect([await picked, line.state, port.opens.length]).toEqual([false, 'uploading', 0]);
  });

  it('a second board that is plugged in during an upload is not taken for the one that was pulled', async () => {
    const { serial, port: mine, line } = rig({ granted: true });
    const away = new FakeBoardPort();
    away.connected = false;
    line.watch(true);
    await pass(1000);
    serial.granted.push(away);
    await line.lend();
    const other = serial.plugIn(away);
    await pass(2000);
    mine.break();
    line.takeBack(null); // the upload failed
    await pass(5000);
    expect([line.state, other.opens.length]).toEqual(['unplugged', 0]);
  });

  it('nor is the board next to the one that was just uploaded to, when that is pulled before the line is open', async () => {
    const { serial, port: mine, line } = rig({ granted: true });
    const other = new FakeBoardPort();
    serial.granted.push(other);
    await line.lend();
    line.watch(true);
    mine.openErrors.push(new DOMException('Failed to open serial port.', 'NetworkError')); // the system is not ready yet
    line.takeBack({ port: mine, baud: 9600 });
    await pass(100);
    mine.connected = false;
    await pass(5000);
    expect([line.state, other.opens.length]).toEqual(['unplugged', 0]);
  });

  describe('after a change to a second board of the same kind', () => {
    /** `first` was connected, then `second` is picked in the chooser. */
    async function change(prepare: (second: FakeBoardPort) => void) {
      const { serial, port: first, line } = rig();
      const second = new FakeBoardPort();
      serial.granted.push(second);
      line.watch(true);
      void line.connect({ otherBoard: true });
      await pass(1000);
      prepare(second);
      serial.choice = second;
      void line.connect({ otherBoard: true });
      await pass(300);
      serial.choice = null;
      return { serial, first, second, line };
    }
    const busy = () => new DOMException('Failed to open serial port.', 'NetworkError');

    it('that another program uses: when it is pulled, Try again asks and does not take the first one', async () => {
      const { serial, first, second, line } = await change((board) => board.openErrors.push(busy()));
      expect(line.state).toBe('failed');
      second.connected = false;
      void line.connect();
      await pass(1000);
      expect([line.state, first.opens.length, serial.choosers]).toEqual(['failed', 1, 3]);
    });

    it('that another program uses: plugged in again it connects by itself', async () => {
      const { serial, first, second, line } = await change((board) => board.openErrors.push(busy()));
      const again = serial.plugIn(second);
      await pass(2000);
      expect([line.state, again.open_, first.opens.length, serial.choosers]).toEqual(['connected', true, 1, 2]);
    });

    it('that is pulled while it connects: the page waits for it', async () => {
      let opened!: () => void;
      const { first, second, line } = await change((board) => (board.openGate = new Promise((resolve) => (opened = resolve))));
      expect(line.state).toBe('connecting');
      second.connected = false;
      opened();
      await pass(3000);
      expect([line.state, first.opens.length]).toEqual(['unplugged', 1]);
    });
  });

  it('a connection that keeps breaking stops with a message instead of trying forever', async () => {
    const { port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    for (let i = 0; i < 10 && line.state !== 'failed'; i++) {
      port.break(false); // the cable is still in
      await pass(2000);
    }
    expect(line.state).toBe('failed');
    expect(line.problem).toMatch(/keeps breaking/);
    expect(port.opens.length).toBe(4);
  });
});

describe('an upload borrows the port', () => {
  it('lend() frees the port; afterwards the new sketch is read at its own speed', async () => {
    const { port, line, states } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    await line.lend();
    expect([line.state, port.open_]).toEqual(['uploading', false]);
    line.takeBack({ port, baud: 115200 });
    await pass(1000);
    expect(line.state).toBe('connected');
    expect(port.opens).toEqual([9600, 115200]);
    expect(states).toEqual(['connecting', 'connected', 'uploading', 'connecting', 'connected']);
  });

  it('nobody looks: the port stays free after the upload until the Serial Monitor is opened', async () => {
    const { port, line } = rig({ granted: true });
    await line.lend();
    line.takeBack({ port, baud: 19200 });
    await pass(2000);
    expect([line.state, port.opens.length]).toEqual(['off', 0]);
    line.watch(true);
    await pass(1000);
    expect([line.state, port.opens[0]]).toEqual(['connected', 19200]);
  });

  it('with two boards of the same kind, the Serial Monitor reads the one that was just uploaded to', async () => {
    const { serial, port, line } = rig({ granted: true });
    const other = new FakeBoardPort();
    serial.granted.unshift(other);
    await line.lend();
    line.takeBack({ port, baud: 9600 });
    line.watch(true);
    await pass(1000);
    expect([line.state, port.open_, other.opens.length, serial.choosers]).toEqual(['connected', true, 0, 0]);
    await line.disconnect();
    void line.connect();
    await pass(1000);
    expect([line.state, port.open_, other.opens.length, serial.choosers]).toEqual(['connected', true, 0, 0]);
  });

  it('a sketch that does not print: no line, so the board is not restarted for nothing', async () => {
    const { port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    await line.lend();
    line.takeBack({ port, baud: null });
    await pass(2000);
    expect([line.state, port.opens.length]).toEqual(['off', 1]);
  });

  it('a failed upload: a line that was up comes back, one that was not stays off', async () => {
    const { port, line } = rig({ granted: true });
    await line.lend();
    line.takeBack(null);
    await pass(2000);
    expect([line.state, port.opens.length]).toEqual(['off', 0]);
    line.watch(true);
    await pass(1000);
    await line.lend();
    line.takeBack(null);
    await pass(2000);
    expect([line.state, port.opens.length]).toEqual(['connected', 2]);
  });

  it('an upload right after Connect waits until the half-open port is closed', async () => {
    const { port, line } = rig({ granted: true });
    void line.connect();
    await pass(100); // in the middle of the reset
    expect([line.state, port.open_]).toEqual(['connecting', true]);
    const free = line.lend();
    await pass(100);
    await free;
    expect([line.state, port.open_]).toEqual(['uploading', false]);
  });

  it('a port that never finishes closing does not hold the upload up for long', async () => {
    const { port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    port.closeGate = new Promise(() => undefined);
    let free = false;
    void line.lend().then(() => (free = true));
    await pass(5000);
    expect(free).toBe(true);
  });

  it('a new sketch that prints ends an earlier Disconnect', async () => {
    const { port, line } = rig({ granted: true });
    line.watch(true);
    await pass(1000);
    await line.disconnect();
    await line.lend();
    line.takeBack({ port, baud: 9600 });
    await pass(2000);
    expect(line.state).toBe('connected');
  });
});

it('dispose() closes the port and stops listening to the browser', async () => {
  const { serial, port, line } = rig({ granted: true });
  line.watch(true);
  await pass(1000);
  expect(serial.listenerCount()).toBe(1);
  line.dispose();
  await pass(1000);
  expect([port.open_, serial.listenerCount()]).toEqual([false, 0]);
});

describe('against the emulated board (ATmega328P + Optiboot, real time)', () => {
  it('upload, then the compiled sketch\'s own Serial output from its first line', async () => {
    vi.useRealTimers();
    const sim = newOptibootUno();
    sim.runForMs(200);
    const port = new RealtimeSimSerialPort(sim);
    const serial: WebSerialLike = { requestPort: async () => port, getPorts: async () => [port] };
    const line = new BoardSerial({ ports: new BoardPorts({ serial, storage: null }), noSerial: null });
    lines.push(line);
    let text = '';
    line.setListener({ onText: (t) => (text += t), onChange: () => undefined });
    try {
      await line.connect();
      expect(line.state).toBe('connected');
      await line.lend(); // the upload needs the port for itself
      await uploadWithWebSerial(readText(fixture('01_blink_red.hex')), { port });
      line.watch(true);
      line.takeBack({ port, baud: 9600 });
      const deadline = performance.now() + 20_000;
      while (!/OFF\r\nON/.test(text) && performance.now() < deadline) await new Promise((r) => setTimeout(r, 50));
      // From setup() on: no half line of the run between the upload and the reset.
      expect(text).toMatch(/^(ZERO1[^\r]*\r\n)?ON\r\nOFF\r\nON/);
    } finally {
      line.dispose();
      port.stop();
    }
  }, 60_000);
});
