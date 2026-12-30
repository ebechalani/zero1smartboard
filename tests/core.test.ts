import { describe, expect, it, vi } from 'vitest';
import { Board } from '../src/runtime/board';
import { VirtualClock } from '../src/runtime/clock';
import { createCoreApi } from '../src/runtime/core';
import { RgbPeripheral } from '../src/peripherals/rgb';
import { UltrasonicPeripheral } from '../src/peripherals/ultrasonic';
import { Z1, type BoardEvent, type ConsoleMessage, type RuntimeContext } from '../src/types';

type Api = Record<string, (...args: unknown[]) => unknown>;

/** A clock that wakes the sketch too late, as a busy page does; a wait under a millisecond is exact, as in RealClock. */
class LateClock extends VirtualClock {
  late = 0;
  /** Called when the time is up, before the sketch goes on: an interrupt can come in between. */
  beforeWaking = (): void => {};
  override async sleep(ms: number, signal?: AbortSignal): Promise<void> {
    await super.sleep(ms >= 1 ? ms + this.late : ms, signal);
    this.beforeWaking();
  }
}

function make<C extends VirtualClock = VirtualClock>(clock: C = new VirtualClock() as C): { api: Api; board: Board; clock: C; events: BoardEvent[]; messages: ConsoleMessage[]; ctx: RuntimeContext } {
  const board = new Board(clock);
  const events: BoardEvent[] = [];
  const messages: ConsoleMessage[] = [];
  board.on((e) => events.push(e));
  const ctx: RuntimeContext = {
    board,
    clock,
    console: (m) => messages.push(m),
    signal: new AbortController().signal,
    throwIfStopped: () => {},
    tick: async () => {},
    deadline: null,
  };
  return { api: createCoreApi(ctx) as Api, board, clock, events, messages, ctx };
}

describe('core API', () => {
  it('map() uses integer arithmetic like the AVR', () => {
    const { api } = make();
    expect(api.map!(512, 0, 1023, 0, 255)).toBe(127);
    expect(api.map!(1023, 0, 1023, 0, 255)).toBe(255);
    expect(api.map!(0, 0, 1023, 255, 0)).toBe(255);
    expect(api.map!(50, 0, 100, -100, 100)).toBe(0);
    expect(api.map!(-5, -10, 0, 0, 10)).toBe(5);
  });

  it('constrain, min, max, abs, sq, round', () => {
    const { api } = make();
    expect(api.constrain!(300, 0, 255)).toBe(255);
    expect(api.constrain!(-3, 0, 255)).toBe(0);
    expect(api.min!(3, 9)).toBe(3);
    expect(api.max!(3, 9)).toBe(9);
    expect(api.abs!(-4)).toBe(4);
    expect(api.sq!(7)).toBe(49);
    expect(api.round!(2.5)).toBe(3);
    expect(api.round!(-2.5)).toBe(-3);
  });

  it('random is deterministic after randomSeed and respects the bounds', () => {
    const { api } = make();
    api.randomSeed!(42);
    const a = Array.from({ length: 20 }, () => api.random!(10, 20) as number);
    api.randomSeed!(42);
    const b = Array.from({ length: 20 }, () => api.random!(10, 20) as number);
    expect(a).toEqual(b);
    for (const v of a) {
      expect(v).toBeGreaterThanOrEqual(10);
      expect(v).toBeLessThan(20);
      expect(Number.isInteger(v)).toBe(true);
    }
    expect(api.random!(1)).toBe(0);
  });

  it('shiftOut emits 24 digitalWrite events in the right order', async () => {
    const { api, events } = make();
    api.pinMode!(12, 1);
    api.pinMode!(10, 1);
    events.length = 0;
    await api.shiftOut!(12, 10, 1, 0b10110000); // MSBFIRST
    const writes = events.filter((e) => e.type === 'digitalWrite') as Extract<BoardEvent, { type: 'digitalWrite' }>[];
    expect(writes).toHaveLength(24);
    const dataBits = writes.filter((e) => e.pin === 12).map((e) => e.level);
    expect(dataBits).toEqual([1, 0, 1, 1, 0, 0, 0, 0]);
    expect(writes.slice(0, 3).map((e) => `${e.pin}:${e.level}`)).toEqual(['12:1', '10:1', '10:0']);
    events.length = 0;
    await api.shiftOut!(12, 10, 0, 0b10110000); // LSBFIRST
    const lsb = (events.filter((e) => e.type === 'digitalWrite' && e.pin === 12) as Extract<BoardEvent, { type: 'digitalWrite' }>[]).map((e) => e.level);
    expect(lsb).toEqual([0, 0, 0, 0, 1, 1, 0, 1]);
  });

  it('delay advances the virtual clock and millis/micros follow', async () => {
    const { api, clock } = make();
    expect(api.millis!()).toBe(0);
    await api.delay!(250);
    expect(clock.now()).toBe(250);
    expect(api.millis!()).toBe(250);
    await api.delayMicroseconds!(1500);
    expect(api.micros!()).toBe(251500);
  });

  it('a loop that waits the same short time again and again keeps its speed on a page that wakes it late', async () => {
    const steps: [string, (api: Api, i: number, board: Board) => void][] = [
      ['nothing', () => {}],
      ['a fade', (api, i) => void api.analogWrite!(11, 1 + i)],
      ['a rainbow', (_, i, board) => board.pixelsWrite(Z1.RGB, [((255 - i) << 16) | ((1 + i) << 8)])],
      ['a siren', (api, i) => void api.tone!(8, 400 + i)],
      ['a servo', (_, i, board) => board.servoWrite(9, i)],
      ['a radar', (api) => [1, 0].forEach((level) => api.digitalWrite!(Z1.US_TRIG, level))], // a whole pulse in each step
    ];
    for (const [what, step] of steps) {
      for (const [ms, late] of [[15, 9], [15, 40], [2, 4], [30, 16]] as const) {
        const { api, board, clock } = make(new LateClock());
        board.addPeripheral(new RgbPeripheral(Z1.RGB));
        clock.late = late;
        for (let i = 0; i < 200; i++) {
          step(api, i, board);
          await api.delay!(ms);
        }
        expect(clock.now(), `${what}, 200 x delay(${ms}), ${late} ms late`).toBeGreaterThanOrEqual(200 * ms);
        expect(clock.now(), `${what}, 200 x delay(${ms}), ${late} ms late`).toBeLessThanOrEqual(200 * ms + late);
      }
    }
  });

  it('every other delay has its full length, and so has the one after an output jumped', async () => {
    const { api, board, clock } = make(new LateClock());
    board.addPeripheral(new RgbPeripheral(Z1.RGB));
    clock.late = 16;
    const full = async (ms: number, what: string): Promise<void> => {
      const [start, millis] = [clock.now(), api.millis!() as number];
      await api.delay!(ms);
      expect(clock.now() - start, `delay(${ms}), ${what}`).toBe(ms + 16);
      expect((api.millis!() as number) - millis, `delay(${ms}), ${what}`).toBeGreaterThanOrEqual(ms);
    };
    for (const ms of [10, 2, 20, 50, 50, 30, 100, 31, 31, 1, 1, 1]) await full(ms, 'another time than the last one, a long one, or delay(1)');
    const flashes: [string, (on: boolean) => void][] = [
      ['a flash with digitalWrite()', (on) => void api.digitalWrite!(15, on)],
      ['a flash with analogWrite()', (on) => void api.analogWrite!(11, on ? 40 : 0)],
      ['a flash with pinMode()', (on) => void api.pinMode!(16, on ? 2 : 0)],
      ['a beep', (on) => void (on ? api.tone!(8, 440) : api.noTone!(8))],
      ['a flash of the RGB LED', (on) => board.pixelsWrite(Z1.RGB, [on ? 0x002800 : 0])],
      ['a pulse for the latch of the 7 segments', (on) => [1, 0].forEach((level) => on && api.digitalWrite!(11, level))],
      ['bright and dim', (on) => void api.analogWrite!(11, on ? 255 : 20)],
      ['two notes of a phone', (on) => void api.tone!(8, on ? 1000 : 1250)],
      ['two notes next to each other', (on) => void api.tone!(8, on ? 466 : 440)],
      ['a tone on a pin that is HIGH', (on) => void (on ? api.tone!(9, 260) : [api.digitalWrite!(9, 1), api.noTone!(9)])],
      ['orange and green', (on) => board.pixelsWrite(Z1.RGB, [on ? 0xff5000 : 0x50ff00])],
    ];
    for (const [what, flash] of flashes) {
      for (let i = 0; i < 4; i++) {
        flash(true);
        await full(10, what);
        flash(false);
        if (!what.includes('latch')) await full(10, `${what}, the pause`);
      }
      for (let i = 0; i < 4; i++) {
        flash(true);
        await full(10, `${what}, the only delay of the loop`);
        flash(false);
      }
      for (let i = 0; i < 4; i++) {
        flash(true);
        await api.delayMicroseconds!(900);
        flash(false);
        await full(10, `${what}, the pause is the only delay of the loop`);
      }
      board.reset();
    }
    // the next run of a sketch, on the same board
    await api.delay!(10);
    api.digitalWrite!(15, 1);
    board.reset();
    await api.delay!(10);
    api.digitalWrite!(15, 1);
    await full(10, 'a flash after a reset');
  });

  it('follows the outputs of a board with one listener, however often a sketch is started on it', () => {
    const { board, ctx } = make();
    const listen = vi.spyOn(board, 'on');
    createCoreApi(ctx);
    createCoreApi(ctx);
    expect(listen).not.toHaveBeenCalled(); // the first run did it
  });

  it('the ultrasonic sensor sees a trigger pulse made with delay(), however late the page wakes the sketch', async () => {
    for (const pulse of [1, 2, 10]) {
      for (const late of [0, 4, 16, 45]) {
        const { api, board, clock } = make(new LateClock());
        board.addPeripheral(new UltrasonicPeripheral(Z1.US_TRIG, Z1.US_ECHO));
        api.pinMode!(Z1.US_TRIG, 1);
        clock.late = late;
        for (let i = 0; i < 40; i++) {
          if (i < 20) await api.delay!(pulse); // as long as the pulse; after that the pulse is the only delay of the loop
          api.digitalWrite!(Z1.US_TRIG, 1);
          await api.delay!(pulse);
          api.digitalWrite!(Z1.US_TRIG, 0);
          expect(await api.pulseIn!(Z1.US_ECHO, 1, 30_000), `delay(${pulse}), ${late} ms late`).toBe(50 * 58);
        }
      }
    }
  });

  it('millis() and micros() do not tell that the page woke the sketch late from a step of a loop', async () => {
    for (const late of [0, 0.3, 4, 16, 45]) {
      const { api, clock } = make(new LateClock());
      const [millis, micros] = [(): number => api.millis!() as number, (): number => api.micros!() as number];
      clock.advance(12.7);
      for (let i = 0; i < 50; i++) {
        clock.late = i % 3 ? late : 0;
        const [ms, us] = [millis(), micros()];
        const seen: number[] = [];
        clock.beforeWaking = () => void seen.push(micros());
        await api.delay!(15);
        expect([millis() - ms, micros() - us], `${late} ms late`).toEqual([15, 15_000]);
        expect(seen[0]! >= us && seen[0]! <= micros(), 'time never runs backwards, also for an interrupt').toBe(true);
        clock.advance(0.35); // the sketch does something
      }
    }
  });

  it('a long delay is never shorter than it says, and a page that stood still is not caught up with', async () => {
    const { api, clock } = make(new LateClock());
    const took = async (ms: number): Promise<number> => {
      const start = clock.now();
      await api.delay!(ms);
      return clock.now() - start;
    };
    clock.late = 30;
    await api.delay!(10);
    clock.late = 0;
    const before = api.millis!() as number;
    expect(await took(2000)).toBe(2000); // the DHT22 needs its two seconds
    expect((api.millis!() as number) - before).toBeGreaterThanOrEqual(2000);
    expect(await took(10)).toBe(10); // nor is the lateness kept for later
    clock.late = 5000; // another program, another tab, a dialog of the browser
    await api.delay!(20);
    clock.late = 0;
    let skipped = 0;
    while ((await took(20)) < 20) skipped++;
    expect(skipped).toBe(3); // 50 ms of the sketch, not 5 seconds
  });

  it('tone with a duration ends by itself and only one tone plays at a time', async () => {
    const { api, board, clock } = make();
    api.tone!(8, 440, 100);
    expect(board.pins[8]!.tone).toBe(440);
    api.tone!(9, 880);
    expect(board.pins[9]!.tone).toBeNull();
    await clock.sleep(150);
    await new Promise((r) => setImmediate(r));
    expect(board.pins[8]!.tone).toBeNull();
    api.tone!(8, 262);
    expect(board.pins[8]!.tone).toBe(262);
    api.noTone!(8);
    expect(board.pins[8]!.tone).toBeNull();
  });

  it('warns once when digitalWrite is used without pinMode', () => {
    const { api, messages } = make();
    api.digitalWrite!(15, 1);
    api.digitalWrite!(15, 0);
    expect(messages.filter((m) => /pinMode\(A1, OUTPUT\)/.test(m.text))).toHaveLength(1);
    api.pinMode!(16, 1);
    api.digitalWrite!(16, 1);
    expect(messages).toHaveLength(1);
  });

  it('rejects pins that do not exist on the UNO', () => {
    const { api } = make();
    expect(() => api.pinMode!(20, 1)).toThrow(/does not exist/);
  });

  it('bit helpers and char classification', () => {
    const { api } = make();
    expect(api.bit!(3)).toBe(8);
    expect(api.bitRead!(0b1010, 1)).toBe(1);
    expect(api.lowByte!(0x1234)).toBe(0x34);
    expect(api.highByte!(0x1234)).toBe(0x12);
    expect(api.word!(0x12, 0x34)).toBe(0x1234);
    expect(api.isDigit!('7')).toBe(true);
    expect(api.isDigit!(55)).toBe(true);
    expect(api.isAlpha!('a')).toBe(true);
    expect(api.toUpperCase!('a')).toBe('A'.charCodeAt(0));
  });

  it('exposes the Arduino constants', () => {
    const { api } = make();
    expect(api.HIGH).toBe(1);
    expect(api.A3).toBe(17);
    expect(api.LED_BUILTIN).toBe(13);
    expect(api.INPUT_PULLUP).toBe(2);
    expect(api.PI).toBeCloseTo(Math.PI);
  });
});
