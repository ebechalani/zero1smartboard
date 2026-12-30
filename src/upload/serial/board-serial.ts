/**
 * The Serial Monitor's line to the real board: opens the board's USB serial port (Web Serial),
 * hands over what the sketch on the board prints and sends it what the student types. No DOM here:
 * src/ui/serial-monitor.ts shows it. See docs/UPLOAD.md §7.
 *
 * - The port is opened only while someone looks (`watch(true)`), or on Connect; a board chosen
 *   before needs no chooser (BoardPorts, shared with Upload).
 * - Connecting resets the board, like opening the Arduino IDE's Serial Monitor: the sketch starts
 *   again and nothing printed by setup() is missed.
 * - A serial port has one owner at a time: an upload borrows it (`lend()`) and gives it back
 *   (`takeBack()`).
 * - A pulled cable is waited for: the line comes back when the board is plugged in again (as a new
 *   port: the browser never revives the old one), and never with another board instead.
 */
import { DEFAULT_TIMING, resetBoard } from './uploader';
import { abortReason, realClock, type Clock } from './port';
import { BLOCKED_MS, BLOCKED_TEXT, UploadError } from './errors';
import { BoardPorts, noSerialReason, type NoSerialReason } from './board-ports';
import { WebSerialUploadPort, type WebSerialPortLike } from './webserial';

export type BoardLineState =
  /** No line: never connected, or the student pressed Disconnect. */
  | 'off'
  | 'connecting'
  | 'connected'
  /** An upload has the port. */
  | 'uploading'
  /** The cable was pulled: the line comes back with the board. */
  | 'unplugged'
  /** The last try did not work: `problem` says why. */
  | 'failed';

export interface BoardLineListener {
  /** Text from the board (UTF-8), in pieces as it arrives: partial lines, several lines. */
  onText(text: string): void;
  /** `state`, `problem` or `baud` changed. */
  onChange(): void;
}

/** What the Serial Monitor needs from the line (BoardSerial implements it; the UI tests use a fake). */
export interface BoardLine {
  /** Why this browser cannot read a real board ('' when it can). */
  readonly unsupported: string;
  readonly state: BoardLineState;
  /** 'failed': what went wrong and what to do, in plain English. After a chooser closed without a board: the tip. */
  readonly problem: string;
  readonly baud: number;
  /** The speed is the student's choice, or the uploaded sketch's: the program in the editor no longer decides it. */
  readonly baudSettled: boolean;
  setListener(listener: BoardLineListener | null): void;
  /**
   * The student looks at the real board's output (or stops looking): while they do, a board chosen
   * before connects by itself, now or when it is plugged in, unless they pressed Disconnect.
   */
  watch(on: boolean): void;
  /** Must be called from a click handler (the browser's chooser needs one). True once connected. */
  connect(options?: { otherBoard?: boolean }): Promise<boolean>;
  disconnect(): Promise<void>;
  /**
   * The speed of the line; an open line is opened again at the new speed (the board restarts).
   * `settled` false: only a guess, from the program in the editor.
   */
  setBaud(baud: number, settled?: boolean): void;
  /** False when nothing was sent (no line). */
  send(text: string): Promise<boolean>;
}

export const NO_SERIAL_TEXT: Record<NoSerialReason, string> = {
  'no-serial': 'This browser cannot read a real board. Open this page in Google Chrome or Microsoft Edge on a computer.',
  'insecure-context': 'Reading the real board needs a secure page (https:// or localhost).',
};

/** After the chooser closed without a board. */
export const NO_BOARD_CHOSEN = 'No board chosen. Is it not in the list? Check the USB cable; on Windows the board also needs its driver (Upload → My board is not in the list).';

/** After release(). */
export const LEFT_FREE = 'Not connected: the Arduino IDE can use the board now. Close its Serial Monitor before you connect here again.';

/** The line broke again and again without the cable being pulled. */
const UNSTABLE = 'The connection to the board keeps breaking. Try another USB cable or port, then connect again.';

export const DEFAULT_BAUD = 9600;
/** After an upload or a new plug-in the system may need a moment before the port opens. */
const RETRY_MS = 500;
const RETRIES = 4;
/** From the browser's "plugged in" event to the first try. */
const SETTLE_MS = 400;
/** A line that lasted this long was a good one. */
const STABLE_MS = 5000;
const MAX_BREAKS = 3;
/** One wait for bytes; only bounds how long a timer lives. */
const LISTEN_MS = 60_000;
/** How long closing waits for a text still being sent. */
const SEND_GRACE_MS = 500;
/** How long closing may take: a driver that hangs must not hold up an upload. */
const CLOSE_MS = 3000;

export interface BoardSerialOptions {
  ports?: BoardPorts;
  clock?: Clock;
  /** Overrides the feature detection (tests); null = supported. */
  noSerial?: NoSerialReason | null;
}

export class BoardSerial implements BoardLine {
  readonly unsupported: string;
  state: BoardLineState = 'off';
  problem = '';
  baud = DEFAULT_BAUD;
  baudSettled = false;

  private readonly ports: BoardPorts;
  private readonly clock: Clock;
  private listener: BoardLineListener | null = null;
  /** The open port, and the board it belongs to (kept to open the same one again). */
  private line: WebSerialUploadPort | null = null;
  private board: WebSerialPortLike | null = null;
  /** The other boards that are plugged in next to it. */
  private others: WebSerialPortLike[] = [];
  /** Ends the current line, or the current try to open one. */
  private abort: AbortController | null = null;
  /** Opening and closing one after the other: a port must be closed before it opens again. */
  private jobs: Promise<unknown> = Promise.resolve();
  private sending: Promise<unknown> = Promise.resolve();
  /** Incremented by everything that is done with the line: a board that was looked up before is dropped. */
  private request = 0;
  /** The same for what a person asked for. The board they pick in the chooser only gives way to this, not to what the page did by itself while it was open. */
  private wish = 0;
  private watching = false;
  /** The student pressed Disconnect, or another program needs the board: nothing connects by itself until they connect again. */
  private declined = false;
  /** The line was up when an upload borrowed the port. */
  private lentLine = false;
  private breaks = 0;
  private readonly stopPlugged: () => void;

  constructor(options: BoardSerialOptions = {}) {
    this.ports = options.ports ?? new BoardPorts();
    this.clock = options.clock ?? realClock;
    const reason = options.noSerial === undefined ? noSerialReason(this.ports.serial) : options.noSerial;
    this.unsupported = reason ? NO_SERIAL_TEXT[reason] : '';
    this.stopPlugged = this.ports.onPlugged(() => void this.plugged());
  }

  setListener(listener: BoardLineListener | null): void {
    this.listener = listener;
  }

  watch(on: boolean): void {
    this.watching = on;
    if (on && this.state === 'off') void this.connectKnown(1);
  }

  async connect(options: { otherBoard?: boolean } = {}): Promise<boolean> {
    if (this.unsupported) return false;
    const wish = ++this.wish;
    this.request++;
    this.declined = false;
    let port = options.otherBoard ? null : await this.lookUp();
    if (!port) {
      const asked = this.clock.now();
      try {
        port = await this.ports.request();
      } catch (err) {
        if (wish !== this.wish) return false;
        const byHand = err instanceof UploadError && err.code === 'ABORTED' && this.clock.now() - asked >= BLOCKED_MS;
        const up = this.state === 'connected' || this.state === 'connecting';
        if (byHand) this.set(this.state, up ? '' : NO_BOARD_CHOSEN);
        // Closed at once: the browser refused to show the chooser. A line that is up stays up all the same.
        else this.set(up ? this.state : 'failed', err instanceof UploadError && err.code === 'ABORTED' ? BLOCKED_TEXT : messageOf(err));
        return false;
      }
    }
    if (wish !== this.wish) return false;
    if (port === this.board && (this.state === 'connected' || this.state === 'connecting')) {
      this.set(this.state); // the line is there already; a problem that was shown is over
      return true;
    }
    this.breaks = 0;
    return this.open(port, 1);
  }

  disconnect(): Promise<void> {
    this.wish++;
    this.declined = true;
    return this.end('off');
  }

  /**
   * Another program is about to use the board (the Arduino IDE, which cannot open a port this page
   * holds): the line lets go of it and stays away until Connect, or an upload of a sketch that prints.
   */
  release(): void {
    if (this.state === 'uploading') return;
    this.wish++;
    this.declined = true;
    if (this.state === 'connected' || this.state === 'connecting' || this.state === 'unplugged') void this.end('off', LEFT_FREE);
  }

  setBaud(baud: number, settled = true): void {
    if (settled) this.baudSettled = true;
    if (baud === this.baud) return;
    this.baud = baud;
    if (this.board && (this.state === 'connected' || this.state === 'connecting')) void this.open(this.board, 1);
    else this.listener?.onChange();
  }

  send(text: string): Promise<boolean> {
    const line = this.line;
    if (!line || this.state !== 'connected') return Promise.resolve(false);
    const sent = this.sending.then(async () => {
      try {
        await line.write(new TextEncoder().encode(text));
        return true;
      } catch {
        return false; // the board is gone: the read loop sees it too and says so
      }
    });
    this.sending = sent;
    return sent;
  }

  /** An upload needs the port. Resolves once it is free. */
  lend(): Promise<void> {
    this.wish++;
    this.lentLine = this.state === 'connected' || this.state === 'connecting';
    return this.end('uploading');
  }

  /**
   * The upload is over. `port`: the board that now runs the new sketch, with the speed of its
   * Serial.begin() when it prints (null: it does not); no `port`: the upload failed, and a line
   * that was up before comes back.
   */
  takeBack(result: { port: WebSerialPortLike; baud: number | null } | null): void {
    if (this.state !== 'uploading') return;
    const again = this.lentLine;
    this.lentLine = false;
    if (result) {
      this.board = result.port;
      if (result.baud !== null) {
        this.baud = result.baud;
        this.baudSettled = true;
        this.declined = false; // a sketch that prints was just uploaded: its output is what one wants to see
      }
    }
    this.breaks = 0;
    const show = result ? result.baud !== null && (again || this.watching) : again;
    if (show && this.board) void this.open(this.board, RETRIES);
    else this.set('off');
  }

  dispose(): void {
    this.stopPlugged();
    this.wish++;
    this.listener = null;
    this.watching = false;
    this.declined = true;
    void this.end('off');
  }

  // -------------------------------------------------------------------------

  private set(state: BoardLineState, problem = ''): void {
    if (state === this.state && problem === this.problem) return;
    this.state = state;
    this.problem = problem;
    this.listener?.onChange();
  }

  private job<T>(work: () => Promise<T>): Promise<T> {
    const done = this.jobs.then(work, work);
    this.jobs = done.catch(() => undefined);
    return done;
  }

  /** Close the line, or stop opening one; the state is the new one at once. */
  private end(state: BoardLineState, problem = ''): Promise<void> {
    this.request++;
    this.abort?.abort();
    this.abort = null;
    this.set(state, problem);
    return this.job(() => this.hangUp());
  }

  private async hangUp(): Promise<void> {
    const line = this.line;
    this.line = null;
    if (!line) return;
    await Promise.race([this.sending, this.clock.sleep(SEND_GRACE_MS)]);
    await Promise.race([line.close(), this.clock.sleep(CLOSE_MS)]);
  }

  /**
   * The board of this line, or the one chosen before, when it is plugged in. After its cable was pulled, or
   * when the line failed, only the board itself: another one is for a person to choose.
   */
  private lookUp(): Promise<WebSerialPortLike | null> {
    return this.board && this.state !== 'off' ? this.ports.again(this.board, this.others) : this.ports.known(this.board);
  }

  /** Without a chooser. */
  private async connectKnown(tries: number): Promise<void> {
    if (this.unsupported || this.declined) return;
    const request = ++this.request;
    const port = await this.lookUp();
    if (port && request === this.request) await this.open(port, tries);
  }

  private open(port: WebSerialPortLike, tries: number): Promise<boolean> {
    this.request++;
    this.abort?.abort();
    const abort = new AbortController();
    const { signal } = abort;
    this.abort = abort;
    this.board = port;
    void this.noteOthers();
    this.set('connecting');
    return this.job(async () => {
      await this.hangUp();
      for (let left = tries; !signal.aborted; left--) {
        let line: WebSerialUploadPort | null = null;
        try {
          line = await WebSerialUploadPort.open(port, this.baud, signal);
          await this.restart(line, signal);
          await this.noteOthers();
          if (signal.aborted) throw abortReason(signal);
          this.line = line;
          this.ports.remember(port);
          this.set('connected');
          void this.listen(line, signal);
          return true;
        } catch (err) {
          await line?.close();
          if (signal.aborted) break;
          if (port.connected === false) {
            // The cable was pulled (during an upload, say): go on with the board's new port, now or once it is there.
            const again = await this.ports.again(port, this.others);
            if (signal.aborted) break;
            if (!again) {
              this.set('unplugged');
              void this.comeBack();
              break;
            }
            this.board = port = again;
            left = RETRIES + 1;
          } else if (left <= 1) {
            this.set('failed', messageOf(err));
            break;
          }
          await this.clock.sleep(RETRY_MS, signal).catch(() => undefined);
        }
      }
      return false;
    });
  }

  /** Reset the board (DTR), then drop what it sent before: the output starts with setup(). */
  private async restart(line: WebSerialUploadPort, signal: AbortSignal): Promise<void> {
    try {
      await resetBoard(line, this.clock, DEFAULT_TIMING, signal);
    } catch (err) {
      if (signal.aborted) throw err;
      // A port without control lines: read it as it is.
    }
    line.discardInput();
  }

  private async listen(line: WebSerialUploadPort, signal: AbortSignal): Promise<void> {
    const decoder = new TextDecoder();
    const since = this.clock.now();
    line.onUnreadable = (chars) => this.listener?.onText('\uFFFD'.repeat(chars)); // as the decoder writes bytes that are no text
    try {
      for (;;) {
        const bytes = await line.read(LISTEN_MS, signal);
        if (signal.aborted) return;
        const text = bytes ? decoder.decode(bytes, { stream: true }) : '';
        if (text) this.listener?.onText(text);
      }
    } catch {
      if (signal.aborted) return; // disconnected, lent to an upload, or opened at another speed
      this.breaks = this.clock.now() - since < STABLE_MS ? this.breaks + 1 : 1;
      if (this.breaks > MAX_BREAKS) {
        await this.end('failed', UNSTABLE);
        return;
      }
      await this.end('unplugged');
      await this.comeBack();
    }
  }

  /** A board of this page was plugged in: the one that is waited for, or another one. */
  private plugged(): Promise<void> {
    const inUse = this.state === 'connected' || this.state === 'connecting' || this.state === 'uploading';
    return inUse ? this.noteOthers() : this.comeBack();
  }

  /** Not when the board itself is away: the one that came may be it, and the read loop has not seen the break yet. */
  private async noteOthers(): Promise<void> {
    const present = await this.ports.present();
    if (this.board && present.includes(this.board)) this.others = present.filter((p) => p !== this.board);
  }

  /** Open the line again when its board is there: after it was plugged in, or after a break without an unplug. */
  private async comeBack(): Promise<void> {
    const wanted = (): boolean => this.state === 'unplugged' || (this.watching && (this.state === 'off' || this.state === 'failed'));
    if (!wanted()) return;
    await this.clock.sleep(SETTLE_MS);
    if (wanted()) await this.connectKnown(RETRIES);
  }
}

function messageOf(err: unknown): string {
  return err instanceof UploadError ? err.message : `Could not read the board: ${(err as Error)?.message ?? String(err)}`;
}
