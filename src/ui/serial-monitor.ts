/**
 * Serial Monitor tab: shows what the sketch prints with `Serial.print` and
 * lets the student type text back to the sketch, like the Arduino IDE. In
 * Python mode its texts speak of the program and print() (`setWords`).
 *
 * Two sources, each with its own output, chosen with the switch at the top: the
 * **simulation** (the virtual board) and the **real board** on the USB cable
 * (`options.board`, src/upload/serial/board-serial.ts, docs/UPLOAD.md §7). Clear
 * and the send box act on the one that is shown.
 */
import type { BoardLine } from '../upload/serial/board-serial';

export type LineEnding = 'none' | 'newline' | 'cr' | 'both';

/** Characters appended to the typed text for each line-ending choice. */
export const LINE_ENDING_SUFFIX: Readonly<Record<LineEnding, string>> = {
  none: '',
  newline: '\n',
  cr: '\r',
  both: '\r\n',
};

const LINE_ENDING_LABELS: Readonly<Record<LineEnding, string>> = {
  none: 'No line ending',
  newline: 'Newline',
  cr: 'Carriage return',
  both: 'Both NL & CR',
};

/** Default number of lines kept in the output area. */
export const DEFAULT_MAX_LINES = 5000;
/** A line longer than this goes on in the next one (a board that never sends a newline, or the wrong baud rate). */
export const MAX_LINE_CHARS = 2000;

/** The usual speeds of a serial line. */
export const BAUD_RATES = [300, 1200, 2400, 4800, 9600, 19200, 31250, 38400, 57600, 74880, 115200, 230400, 250000, 500000, 1000000] as const;

/** What the board sent is shown in batches: a fast board sends thousands of lines a second. */
const FLUSH_MS = 40;
/** Text waiting to be shown; the oldest is dropped (a page in the background shows less often). */
const MAX_WAITING_CHARS = 200_000;
/** The wrong-speed tip: so many of the last characters were unreadable. */
const GARBLED_WINDOW = 200;
const GARBLED_MIN = 24;
const GARBLED_SHARE = 0.25;

/** Whose output is shown. */
export type SerialSource = 'simulation' | 'board';

/** A hint: text, with `{ code }` parts shown as code. */
type HintWords = readonly (string | { code: string })[];

/**
 * The texts that name what prints and what reads the typed text: the sketch (Code and Blocks
 * mode), the program (Python mode, docs/PYTHON.md §7.9).
 */
export interface SerialWords {
  /** The hint while nothing is printed. */
  hint: HintWords;
  /** The real board is connected at this speed and silent: what makes it print. */
  boardHint(baud: number): HintWords;
  /** The tip under unreadable characters: which speed is the right one. */
  garbled: string;
  /** The send box's placeholder and `aria-label`. */
  placeholder: string;
  inputLabel: string;
  /** The Send button's `aria-label`. */
  sendLabel: string;
}

/** Code and Blocks mode: the Arduino sketch prints and reads. */
export const SKETCH_SERIAL_WORDS: SerialWords = {
  hint: ['Nothing printed yet. Put ', { code: 'Serial.begin(9600);' }, ' in ', { code: 'setup()' }, ' and use ', { code: 'Serial.println("Hello");' }, ' to see text here.'],
  boardHint: (baud) => [
    'The sketch on the board must print: ',
    { code: `Serial.begin(${baud});` },
    ' in ',
    { code: 'setup()' },
    ', with the same number as above, and ',
    { code: 'Serial.println(…);' },
    '.',
  ],
  garbled: 'Unreadable characters? Set the speed above to the number in Serial.begin(…) of the sketch on the board.',
  placeholder: 'Type text to send to the sketch and press Enter',
  inputLabel: 'Text to send to the sketch',
  sendLabel: 'Send text to the sketch',
};

/** The send box while the real board is shown. */
const BOARD_SEND_WORDS = {
  placeholder: 'Type text to send to the board and press Enter',
  placeholderOff: 'Connect the board to send it text',
  inputLabel: 'Text to send to the real board',
  sendLabel: 'Send text to the real board',
};

/** The line under the switch and the text of the empty output, per state of the real board's line. */
export const BOARD_TEXT = {
  off: 'The real board is not connected.',
  connecting: 'Connecting to the board…',
  connected: 'Connected: these values come from the real board.',
  uploading: 'Waiting: the upload is using the board.',
  unplugged: 'The board was unplugged. Plug it in again. If nothing happens then, connect it here.',
  connect: 'Connect the board…',
  again: 'Try again',
  disconnect: 'Disconnect',
  disconnectTitle: 'Lets go of the board, so that another program, such as the Arduino IDE, can use it',
  cancel: 'Cancel',
  other: 'Choose another board…',
} as const;

export interface SerialMonitorOptions {
  /** Called with the text to inject into the sketch's RX buffer (line ending included). */
  onSend(text: string): void;
  maxLines?: number;
  /** The real board's line; absent (the teacher's review frame): the simulation only, no switch. */
  board?: BoardLine | null;
  /** The speed of the current program's Serial.begin(), null when it names none: the real board's line starts with it. */
  programBaud?(): number | null;
  /** The real board sent text (the app marks the hidden tab). */
  onBoardText?(): void;
}

export interface SerialMonitor {
  /** Append text printed by the simulated sketch (may contain several or partial lines). */
  append(text: string): void;
  /** Insert a dim divider in the simulation's output, used when the sketch is restarted. */
  addDivider(label: string): void;
  /** Clear the simulation's output. */
  clear(): void;
  /** Update the simulation's "9600 baud" label (display only). */
  setBaud(baud: number): void;
  setLineEnding(ending: LineEnding): void;
  getLineEnding(): LineEnding;
  /**
   * Force Newline (the choice is disabled, `title` says why), or give the choice back with the
   * student's own setting (null). Python's input() reads one line (docs/PYTHON.md §7.9).
   */
  forceNewline(title: string | null): void;
  /** The hints and the send box's texts in the current mode (default SKETCH_SERIAL_WORDS). */
  setWords(words: SerialWords): void;
  /** Send whatever is in the input box (same as pressing Enter). */
  send(): void;
  /** The simulation's whole output as plain text, lines joined with '\n'. */
  getText(): string;
  /** The real board's output, likewise. */
  getBoardText(): string;
  /** Number of line elements in the simulation's output (including the line being written). */
  lineCount(): number;
  focusInput(): void;
  /** Whose output is shown. */
  source(): SerialSource;
  showSource(source: SerialSource): void;
  /** The tab was opened or left: the real board connects only while someone looks. */
  setVisible(visible: boolean): void;
  destroy(): void;
}

/** Append the selected line ending to typed text. */
export function applyLineEnding(text: string, ending: LineEnding): string {
  return text + LINE_ENDING_SUFFIX[ending];
}

/** The sketch without its comments and quoted texts: a `Serial.begin(` in there is not run. */
function codeOnly(source: string): string {
  return source.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, ' ');
}

/**
 * The speed in the sketch's first `Serial.begin(…)`: a number, or a constant with one
 * (`#define BAUD 115200`, `const long BAUD = 115200;`). Null when it names none.
 */
export function detectBaud(source: string): number | null {
  const code = codeOnly(source);
  const value = /\bSerial\s*\.\s*begin\s*\(\s*(\w+)/.exec(code)?.[1];
  if (value === undefined) return null;
  const number = /^\d/.test(value) ? value : new RegExp(`(?:#[ \\t]*define[ \\t]+${value}[ \\t(]+|\\b${value}\\s*=\\s*)(\\d+)`).exec(code)?.[1];
  const baud = Number.parseInt(number ?? '', 10);
  return baud > 0 ? baud : null;
}

/** True when the sketch opens the serial line: it has something for the Serial Monitor. */
export function usesSerial(source: string): boolean {
  return /\bSerial\s*\.\s*begin\s*\(/.test(codeOnly(source));
}

/** One source's output: a list of lines, with a hint while it is empty. */
interface Log {
  append(text: string): void;
  /** A line of the monitor's own (a divider, the echo of a sent text). */
  note(text: string, className: string, afterCurrent: boolean): void;
  clear(): void;
  text(): string;
  isEmpty(): boolean;
  lineCount(): number;
}

function createLog(output: HTMLElement, hint: HTMLElement, maxLines: number, autoscroll: HTMLInputElement): Log {
  /** The line currently being written (output without a newline yet), and its length. */
  let current = newLine();
  let length = 0;
  output.appendChild(current);

  function newLine(): HTMLElement {
    const line = document.createElement('div');
    line.className = 'z1-serial-line';
    return line;
  }

  function startLine(text: string): void {
    current = newLine();
    current.textContent = text;
    length = text.length;
    output.appendChild(current);
  }

  /** Write on the current line; a very long one goes on in a line of its own (`data-more`, joined again by text()). */
  function write(text: string): void {
    if (text === '') return;
    let rest = text;
    while (length + rest.length > MAX_LINE_CHARS) {
      const head = rest.slice(0, MAX_LINE_CHARS - length);
      if (head) current.appendChild(document.createTextNode(head));
      rest = rest.slice(head.length);
      startLine('');
      current.dataset.more = '';
    }
    if (rest) current.appendChild(document.createTextNode(rest));
    length += rest.length;
  }

  function trim(): void {
    // Counted once: the browser goes through all the lines for it, and there may be thousands too many.
    let extra = output.childElementCount - (maxLines + 1); // +1: the hint element is a child too
    for (let line = output.firstElementChild; line && extra > 0; ) {
      const next = line.nextElementSibling;
      if (line !== hint) {
        line.remove();
        extra--;
      }
      line = next;
    }
  }

  function done(): void {
    trim();
    if (autoscroll.checked) output.scrollTop = output.scrollHeight;
  }

  const lines = (): HTMLElement[] => Array.from(output.querySelectorAll<HTMLElement>('.z1-serial-line'));

  return {
    append(text) {
      if (text.length === 0) return;
      hint.hidden = true;
      const parts = text.replace(/\r/g, '').split('\n');
      write(parts[0]!);
      for (let i = 1; i < parts.length; i++) {
        startLine('');
        write(parts[i]!);
      }
      done();
    },
    note(text, className, afterCurrent) {
      const line = document.createElement('div');
      line.className = `z1-serial-line ${className}`;
      line.textContent = text;
      // A divider keeps its own line even if the sketch stopped mid-line; an echo goes above the unfinished line.
      if (afterCurrent && length > 0) startLine('');
      output.insertBefore(line, current);
      hint.hidden = true;
      done();
    },
    clear() {
      for (const child of Array.from(output.children)) {
        if (child !== hint) child.remove();
      }
      startLine('');
      hint.hidden = false;
    },
    text: () => lines().reduce((all, line, i) => all + (i === 0 || line.dataset.more !== undefined ? '' : '\n') + (line.textContent ?? ''), ''),
    isEmpty: () => !hint.hidden,
    lineCount: () => lines().length,
  };
}

/** Counts the unreadable characters of what the board sent: many of them mean the wrong speed. */
function createGarbleMeter(): { add(text: string): boolean; reset(): void } {
  let seen = 0;
  let bad = 0;
  return {
    add(text) {
      for (const c of text) if (c === '\uFFFD') bad++;
      seen += text.length;
      if (seen > GARBLED_WINDOW) {
        const keep = GARBLED_WINDOW / seen;
        seen = GARBLED_WINDOW;
        bad *= keep;
      }
      return seen >= GARBLED_MIN && bad / seen >= GARBLED_SHARE;
    },
    reset() {
      seen = 0;
      bad = 0;
    },
  };
}

/** Control characters a page cannot show (all but tab, newline and carriage return) as "unreadable", like broken UTF-8. */
const readable = (text: string): string => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '\uFFFD');

/**
 * Mount the serial monitor into `container`.
 */
export function createSerialMonitor(container: HTMLElement, options: SerialMonitorOptions): SerialMonitor {
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  const board = options.board ?? null;
  const lineEndingOptions = (Object.keys(LINE_ENDING_LABELS) as LineEnding[])
    .map((k) => `<option value="${k}"${k === 'newline' ? ' selected' : ''}>${LINE_ENDING_LABELS[k]}</option>`)
    .join('');

  container.classList.add('z1-serial');
  container.innerHTML = `
    <div class="z1-serial-toolbar">
      <div class="z1-serial-source" role="group" aria-label="Whose values to show" data-role="source" ${board ? '' : 'hidden'}>
        <button type="button" class="z1-source-btn" data-role="source-simulation" aria-pressed="true" title="What the simulated board prints">Simulation</button>
        <button type="button" class="z1-source-btn" data-role="source-board" aria-pressed="false" title="What the real board on the USB cable prints"><span class="z1-link-dot" aria-hidden="true"></span>Real board</button>
      </div>
      <label class="z1-check"><input type="checkbox" data-role="autoscroll" checked /> Autoscroll</label>
      <button type="button" class="z1-btn z1-btn-small" data-role="clear" aria-label="Clear serial output">Clear</button>
      <span class="z1-serial-baud" data-role="baud" aria-live="polite">9600 baud</span>
    </div>
    <div class="z1-serial-link" data-role="link" hidden>
      <span class="z1-link-dot" aria-hidden="true"></span>
      <span class="z1-serial-link-text" data-role="link-text" role="status" aria-live="polite"></span>
      <select data-role="board-baud" aria-label="Speed of the real board (Serial.begin)" title="The number in Serial.begin(…) of the sketch on the board"></select>
      <button type="button" class="z1-btn z1-btn-small" data-role="link-action"></button>
      <button type="button" class="z1-btn z1-btn-small" data-role="other-board" hidden>${BOARD_TEXT.other}</button>
    </div>
    <p class="z1-serial-garbled" data-role="garbled" role="status" hidden></p>
    <div class="z1-serial-output" data-role="output" role="log" aria-live="polite" aria-label="Serial output" tabindex="0">
      <div class="z1-serial-hint" data-role="hint"></div>
    </div>
    <div class="z1-serial-output z1-serial-output-board" data-role="board-output" role="log" aria-live="polite" aria-label="Serial output of the real board" tabindex="0" hidden>
      <div class="z1-serial-hint z1-serial-card" data-role="board-hint"></div>
    </div>
    <form class="z1-serial-input" data-role="form">
      <input type="text" data-role="input" autocomplete="off" spellcheck="false" />
      <select data-role="ending" aria-label="Line ending">${lineEndingOptions}</select>
      <button type="submit" class="z1-btn z1-btn-small" data-role="send">Send</button>
    </form>
  `;

  const output = must<HTMLElement>(container, 'output');
  const boardOutput = must<HTMLElement>(container, 'board-output');
  const hint = must<HTMLElement>(container, 'hint');
  const boardHint = must<HTMLElement>(container, 'board-hint');
  const autoscroll = must<HTMLInputElement>(container, 'autoscroll');
  const baudLabel = must<HTMLElement>(container, 'baud');
  const input = must<HTMLInputElement>(container, 'input');
  const endingSelect = must<HTMLSelectElement>(container, 'ending');
  const form = must<HTMLFormElement>(container, 'form');
  const sendButton = must<HTMLButtonElement>(container, 'send');
  const linkRow = must<HTMLElement>(container, 'link');
  const linkText = must<HTMLElement>(container, 'link-text');
  const linkAction = must<HTMLButtonElement>(container, 'link-action');
  const linkOther = must<HTMLButtonElement>(container, 'other-board');
  const boardBaud = must<HTMLSelectElement>(container, 'board-baud');
  const garbled = must<HTMLElement>(container, 'garbled');
  const sourceButtons: Record<SerialSource, HTMLButtonElement> = {
    simulation: must<HTMLButtonElement>(container, 'source-simulation'),
    board: must<HTMLButtonElement>(container, 'source-board'),
  };

  const simulationLog = createLog(output, hint, maxLines, autoscroll);
  const boardLog = createLog(boardOutput, boardHint, maxLines, autoscroll);

  let shown: SerialSource = 'simulation';
  let visible = false;
  let words = SKETCH_SERIAL_WORDS;
  /** The student's own line-ending choice while Newline is forced (null: not forced). */
  let ownEnding: LineEnding | null = null;

  // --- the send box -----------------------------------------------------------

  /** True when typed text has somewhere to go. */
  const canSend = (): boolean => shown === 'simulation' || board?.state === 'connected';

  function applyWords(): void {
    const real = shown === 'board';
    const ready = canSend();
    input.placeholder = !real ? words.placeholder : ready ? BOARD_SEND_WORDS.placeholder : BOARD_SEND_WORDS.placeholderOff;
    input.setAttribute('aria-label', real ? BOARD_SEND_WORDS.inputLabel : words.inputLabel);
    sendButton.setAttribute('aria-label', real ? BOARD_SEND_WORDS.sendLabel : words.sendLabel);
    input.disabled = !ready;
    sendButton.disabled = !ready;
  }

  function setWords(next: SerialWords): void {
    words = next;
    hint.replaceChildren(...next.hint.map(wordNode));
    garbled.textContent = next.garbled;
    boardHint.replaceChildren(...boardHintNodes());
    applyWords();
  }

  function send(): void {
    if (!canSend()) return;
    const text = input.value;
    const line = applyLineEnding(text, endingSelect.value as LineEnding);
    input.value = '';
    if (shown === 'board') {
      flush(); // what the board sent before stays above
      boardLog.note(`› ${text}`, 'z1-serial-sent', false);
      void board!.send(line);
    } else {
      simulationLog.note(`› ${text}`, 'z1-serial-sent', false);
      options.onSend(line);
    }
    input.focus();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    send();
  });
  must<HTMLButtonElement>(container, 'clear').addEventListener('click', () => {
    if (shown === 'simulation') api.clear();
    else clearBoard();
  });

  // --- the real board ----------------------------------------------------------

  let waiting = '';
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  const garble = createGarbleMeter();
  let lastState = board?.state ?? 'off';

  function receive(text: string): void {
    waiting += readable(text);
    if (waiting.length > MAX_WAITING_CHARS) waiting = waiting.slice(-MAX_WAITING_CHARS);
    flushTimer ??= setTimeout(flush, FLUSH_MS);
  }

  function flush(): void {
    if (flushTimer !== null) clearTimeout(flushTimer);
    flushTimer = null;
    if (waiting === '') return;
    const text = waiting;
    waiting = '';
    boardLog.append(text);
    garbled.hidden = !garble.add(text) || shown !== 'board';
    if (shown !== 'board') sourceButtons.board.classList.add('has-new');
    options.onBoardText?.();
  }

  function clearBoard(): void {
    flush();
    boardLog.clear();
    garble.reset();
    garbled.hidden = true;
    showLine(); // the card with the steps is back
  }

  /** The row under the switch, the speed list, the empty output's text and the send box follow the line's state. */
  function showLine(): void {
    if (!board) return;
    const { state } = board;
    const entered = state !== lastState;
    lastState = state;
    if (entered && state === 'connected') {
      flush();
      if (!boardLog.isEmpty()) boardLog.note('— connected: the sketch on the board starts again —', 'z1-serial-divider', true);
      garble.reset();
      garbled.hidden = true;
    }
    if (entered && state === 'unplugged') {
      flush();
      if (!boardLog.isEmpty()) boardLog.note('— the board was unplugged —', 'z1-serial-divider', true);
    }

    container.dataset.line = board.unsupported ? 'unsupported' : state;
    linkRow.dataset.line = container.dataset.line;
    linkText.textContent = board.unsupported || board.problem || (state === 'failed' ? BOARD_TEXT.off : BOARD_TEXT[state]);
    const action = state === 'connected' ? BOARD_TEXT.disconnect : state === 'connecting' ? BOARD_TEXT.cancel : state === 'failed' ? BOARD_TEXT.again : BOARD_TEXT.connect;
    linkAction.textContent = action;
    linkAction.hidden = Boolean(board.unsupported) || state === 'uploading';
    linkAction.title = state === 'connected' ? BOARD_TEXT.disconnectTitle : '';
    linkAction.classList.toggle('z1-btn-primary', state !== 'connected' && state !== 'connecting');
    // Here once the card in the empty output, which has the same button, is gone.
    linkOther.hidden = Boolean(board.unsupported) || boardLog.isEmpty() || (state !== 'off' && state !== 'failed');
    showBauds();
    boardBaud.hidden = Boolean(board.unsupported);
    boardHint.replaceChildren(...boardHintNodes());
    applyWords();
  }

  function showBauds(): void {
    const baud = String(board!.baud);
    if (!Array.from(boardBaud.options, (o) => o.value).includes(baud)) {
      const rates = [...new Set<number>([...BAUD_RATES, board!.baud])].sort((a, b) => a - b);
      boardBaud.replaceChildren(
        ...rates.map((rate) => {
          const option = document.createElement('option');
          option.value = String(rate);
          option.textContent = `${rate} baud`;
          return option;
        }),
      );
    }
    boardBaud.value = baud;
  }

  /** The empty output of the real board says what to do next. */
  function boardHintNodes(): (string | Node)[] {
    if (!board || board.unsupported) return ['The simulation works here; the real board does not.'];
    if (board.state === 'connected') {
      return [
        paragraph('Nothing received yet. ', ...words.boardHint(board.baud), ' Not on the board yet? Press Upload.'),
        otherBoardButton(),
      ];
    }
    if (board.state === 'connecting' || board.state === 'uploading') return [paragraph('The board starts again, then its values show here.')];
    const steps = document.createElement('ol');
    for (const parts of [
      ['Plug the ZERO1 board into a USB port of this computer.'],
      ['Close the Serial Monitor of the Arduino IDE: only one program at a time can read the board.'],
      ['Press ', { strong: board.state === 'failed' ? BOARD_TEXT.again : BOARD_TEXT.connect }, ' and pick the board: the same COM port as in the Arduino IDE.'],
    ]) {
      const li = document.createElement('li');
      li.append(...parts.map(wordNode));
      steps.appendChild(li);
    }
    const title = document.createElement('strong');
    title.textContent = 'See what the real board prints';
    return board.state === 'failed' ? [title, steps, otherBoardButton()] : [title, steps];
  }

  function otherBoardButton(): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'z1-btn z1-btn-small';
    button.dataset.role = 'other-board';
    button.textContent = BOARD_TEXT.other;
    button.addEventListener('click', chooseOther);
    return button;
  }

  function chooseOther(): void {
    void board!.connect({ otherBoard: true });
  }
  linkOther.addEventListener('click', chooseOther);

  linkAction.addEventListener('click', () => {
    if (!board) return;
    if (board.state === 'connected' || board.state === 'connecting') void board.disconnect();
    else void board.connect();
  });
  boardBaud.addEventListener('change', () => board?.setBaud(Number(boardBaud.value)));

  /** Until the student or an upload decides the speed, the next line starts with that of the program in the editor. */
  function suggestBaud(): void {
    if (!board || board.baudSettled || (board.state !== 'off' && board.state !== 'failed')) return;
    const baud = options.programBaud?.() ?? null;
    if (baud !== null) board.setBaud(baud, false);
  }

  // --- the switch ----------------------------------------------------------------

  function showSource(source: SerialSource): void {
    if (source === 'board' && !board) return;
    shown = source;
    const real = source === 'board';
    for (const id of ['simulation', 'board'] as const) {
      sourceButtons[id].setAttribute('aria-pressed', id === source ? 'true' : 'false');
      if (id === source) sourceButtons[id].classList.remove('has-new');
    }
    output.hidden = real;
    boardOutput.hidden = !real;
    linkRow.hidden = !real;
    baudLabel.hidden = real;
    garbled.hidden = true;
    container.dataset.source = source;
    if (real) suggestBaud();
    showLine();
    applyWords();
    const log = real ? boardOutput : output;
    if (autoscroll.checked) log.scrollTop = log.scrollHeight; // it could not scroll while hidden
    board?.watch(visible && real);
  }

  sourceButtons.simulation.addEventListener('click', () => showSource('simulation'));
  sourceButtons.board.addEventListener('click', () => showSource('board'));

  const api: SerialMonitor = {
    append(text) {
      if (text.length === 0) return;
      simulationLog.append(text);
      if (shown !== 'simulation') sourceButtons.simulation.classList.add('has-new');
    },
    addDivider: (label) => simulationLog.note(`— ${label} —`, 'z1-serial-divider', true),
    clear() {
      simulationLog.clear();
      sourceButtons.simulation.classList.remove('has-new');
    },
    setBaud(baud) {
      baudLabel.textContent = `${baud} baud`;
    },
    setLineEnding(ending) {
      if (ownEnding !== null) ownEnding = ending;
      else endingSelect.value = ending;
    },
    getLineEnding: () => endingSelect.value as LineEnding,
    forceNewline(title) {
      if (title !== null) {
        if (ownEnding === null) ownEnding = endingSelect.value as LineEnding;
        endingSelect.value = 'newline';
        endingSelect.disabled = true;
        endingSelect.title = title;
      } else if (ownEnding !== null) {
        endingSelect.value = ownEnding;
        ownEnding = null;
        endingSelect.disabled = false;
        endingSelect.removeAttribute('title');
      }
    },
    setWords,
    send,
    getText: () => simulationLog.text(),
    getBoardText() {
      flush();
      return boardLog.text();
    },
    lineCount: () => simulationLog.lineCount(),
    focusInput() {
      if (!input.disabled) input.focus();
    },
    source: () => shown,
    showSource,
    setVisible(next) {
      visible = next;
      if (visible && shown === 'board') suggestBaud(); // the program may be another one now
      board?.watch(visible && shown === 'board');
    },
    destroy() {
      if (flushTimer !== null) clearTimeout(flushTimer);
      flushTimer = null;
      board?.setListener(null);
    },
  };

  setWords(SKETCH_SERIAL_WORDS);
  container.dataset.source = shown;
  board?.setListener({ onText: receive, onChange: showLine });
  showLine();
  return api;
}

type Word = string | { code: string } | { strong: string };

/** A text, code or strong part of a hint (always text, never markup). */
function wordNode(part: Word): string | HTMLElement {
  if (typeof part === 'string') return part;
  const el = document.createElement('code' in part ? 'code' : 'strong');
  el.textContent = 'code' in part ? part.code : part.strong;
  return el;
}

function paragraph(...parts: Word[]): HTMLElement {
  const p = document.createElement('p');
  p.append(...parts.map(wordNode));
  return p;
}

function must<T extends Element>(root: HTMLElement, role: string): T {
  const el = root.querySelector<T>(`[data-role="${role}"]`);
  if (!el) throw new Error(`serial monitor: missing element "${role}"`);
  return el;
}
