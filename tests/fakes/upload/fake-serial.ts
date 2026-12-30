/**
 * A fake `navigator.serial` and a fake board port, without an emulator: the test says what the
 * board prints, sees what it was sent, pulls the cable and plugs it in again. Models what matters
 * to the Serial Monitor: a port opens once, and never while an earlier open() is still at it; DTR
 * falling restarts the sketch (`onReset`); a pulled cable errors the stream; and the "connect" event
 * brings the board back as a new port, as in Chrome. Browser-only APIs, so that it can also be injected
 * into a real browser for a demonstration.
 */
import type { WebSerialLike, WebSerialOpenOptions, WebSerialPortLike } from '../../../src/upload/serial/webserial';

export class FakeBoardPort implements WebSerialPortLike {
  connected = true;
  /** The speed of every open(), in order. */
  readonly opens: number[] = [];
  closes = 0;
  resets = 0;
  /** What the page sent, as text. */
  received = '';
  /** open() fails with these errors, one per call, then works. */
  readonly openErrors: DOMException[] = [];
  /** open() waits for this promise. */
  openGate: Promise<void> | null = null;
  /** close() waits for this promise (a driver that hangs). */
  closeGate: Promise<void> | null = null;
  /** setSignals() fails (a port without control lines). */
  noSignals = false;
  /** The sketch starts: called after each reset. */
  onReset: (() => void) | null = null;
  private isOpen = false;
  private opening = false;
  private dtr = true;
  private controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  private stream: ReadableStream<Uint8Array> | null = null;
  private sink: WritableStream<Uint8Array> | null = null;

  constructor(readonly ids: { usbVendorId?: number; usbProductId?: number } = { usbVendorId: 0x0403, usbProductId: 0x6001 }) {}

  getInfo(): { usbVendorId?: number; usbProductId?: number } {
    return this.ids;
  }

  get open_(): boolean {
    return this.isOpen;
  }

  async open(options: WebSerialOpenOptions): Promise<void> {
    if (this.opening) throw new DOMException('A call to open() is already in progress.', 'InvalidStateError');
    if (this.isOpen) throw new DOMException('The port is already open.', 'InvalidStateError');
    this.opening = true;
    try {
      if (this.openGate) await this.openGate;
      const error = this.openErrors.shift();
      if (error) throw error;
      if (!this.connected) throw new DOMException('Failed to open serial port.', 'NetworkError');
    } finally {
      this.opening = false;
    }
    this.isOpen = true;
    this.opens.push(options.baudRate);
    this.sink = new WritableStream<Uint8Array>({ write: (chunk) => void (this.received += new TextDecoder().decode(chunk)) });
  }

  async close(): Promise<void> {
    if (!this.isOpen) throw new DOMException('The port is already closed.', 'InvalidStateError');
    if (this.stream?.locked || this.sink?.locked) throw new TypeError('Cannot close a locked stream');
    if (this.closeGate) await this.closeGate;
    this.isOpen = false;
    this.stream = null;
    this.controller = null;
    this.sink = null;
    this.closes++;
  }

  get readable(): ReadableStream<Uint8Array> | null {
    if (!this.isOpen) return null;
    this.stream ??= new ReadableStream<Uint8Array>({
      start: (c) => {
        this.controller = c;
      },
      cancel: () => {
        this.controller = null;
        this.stream = null;
      },
    });
    return this.stream;
  }

  get writable(): WritableStream<Uint8Array> | null {
    return this.isOpen ? this.sink : null;
  }

  async setSignals(s: { dataTerminalReady?: boolean }): Promise<void> {
    if (this.noSignals) throw new DOMException('Failed to set control signals.', 'NetworkError');
    if (s.dataTerminalReady === undefined) return;
    if (s.dataTerminalReady && !this.dtr) {
      this.resets++;
      this.onReset?.();
    }
    this.dtr = s.dataTerminalReady;
  }

  /** The sketch on the board prints. */
  print(text: string | Uint8Array): void {
    this.controller?.enqueue(typeof text === 'string' ? new TextEncoder().encode(text) : text);
  }

  /** A character came in that could not be read (the wrong speed): this stream ends, the port has a new one. */
  garble(kind: 'FramingError' | 'ParityError' | 'BreakError' = 'FramingError'): void {
    const c = this.controller;
    this.controller = null;
    this.stream = null;
    c?.error(new DOMException('The device sent something unreadable.', kind));
  }

  /** The stream breaks. The cable is pulled (`gone`), or only the connection. */
  break(gone = true): void {
    if (gone) this.connected = false;
    const c = this.controller;
    this.controller = null;
    this.stream = null;
    this.isOpen = false;
    this.sink = null;
    c?.error(new DOMException('The device has been lost.', 'NetworkError'));
  }
}

export class FakeSerial implements WebSerialLike {
  /** Ports the student allowed earlier. */
  readonly granted: FakeBoardPort[] = [];
  /** What the chooser gives: a port, or null when the student closes it. */
  choice: FakeBoardPort | null = null;
  choosers = 0;
  private readonly listeners = new Set<() => void>();

  async requestPort(): Promise<WebSerialPortLike> {
    this.choosers++;
    await Promise.resolve();
    if (!this.choice) throw new DOMException('No port selected by the user.', 'NotFoundError');
    if (!this.granted.includes(this.choice)) this.granted.push(this.choice);
    return this.choice;
  }

  async getPorts(): Promise<WebSerialPortLike[]> {
    return [...this.granted];
  }

  addEventListener(_type: 'connect', listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'connect', listener: () => void): void {
    this.listeners.delete(listener);
  }

  listenerCount(): number {
    return this.listeners.size;
  }

  /** The cable of an unplugged board goes in again: like Chrome, a new port for the same board; the old one stays dead. */
  plugIn(port: FakeBoardPort): FakeBoardPort {
    const again = new FakeBoardPort(port.ids);
    again.onReset = port.onReset;
    port.connected = false;
    const at = this.granted.indexOf(port);
    if (at >= 0) this.granted[at] = again;
    for (const listener of [...this.listeners]) listener();
    return again;
  }
}
