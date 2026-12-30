/**
 * The boards this page may talk to, shared by "Upload to board" and the Serial Monitor: the
 * browser's port chooser, the ports it granted earlier, and the board used last. Web Serial keeps
 * the permission for a chosen port, so the chooser is needed once per board, whichever of the two
 * asked first (docs/UPLOAD.md §2).
 */
import { UploadError } from './errors';
import { UNO_USB_FILTERS, getWebSerial, requestBoardPort, type WebSerialLike, type WebSerialPortLike } from './webserial';

/** localStorage key of the USB ids of the board used last (`{"vid":1027,"pid":24577}`). */
export const LAST_PORT_KEY = 'z1.upload.port';

export type PortStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Why this browser cannot talk to a board over USB. */
export type NoSerialReason = 'insecure-context' | 'no-serial';

export interface BoardPortsOptions {
  /** Default: the browser's `navigator.serial` (null where there is none). */
  serial?: WebSerialLike | null;
  /** Where the board used last is remembered (default localStorage; null = nowhere). */
  storage?: PortStorage | null;
}

/** Android: Chrome there has navigator.serial, but for Bluetooth only, never a USB board. */
export function isAndroid(nav: { userAgent?: string; userAgentData?: { platform?: string } } = globalThis.navigator ?? {}): boolean {
  return nav.userAgentData?.platform === 'Android' || /\bAndroid\b/.test(nav.userAgent ?? '');
}

/** Null when this browser can talk to a board over USB. */
export function noSerialReason(serial: WebSerialLike | null = getWebSerial(), android = isAndroid()): NoSerialReason | null {
  // First: Chrome and Edge expose navigator.serial only on secure pages, so on a plain http:// copy
  // the missing serial would otherwise send a Chrome user off to "use Chrome or Edge".
  if ((globalThis as { isSecureContext?: boolean }).isSecureContext === false) return 'insecure-context';
  return !serial || android ? 'no-serial' : null;
}

export class BoardPorts {
  readonly serial: WebSerialLike | null;
  private readonly storage: PortStorage | null;

  constructor(options: BoardPortsOptions = {}) {
    this.serial = options.serial === undefined ? getWebSerial() : options.serial;
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
  }

  /**
   * Show the browser's port chooser. Must be called from a click handler. By default it lists the
   * usual USB-serial chips of UNO-type boards; `anyPort` lists every serial port.
   */
  request(options: { anyPort?: boolean } = {}): Promise<WebSerialPortLike> {
    if (!this.serial) return Promise.reject(new UploadError('UNSUPPORTED', 'This browser cannot talk to USB boards. Use Google Chrome or Microsoft Edge on a computer.'));
    return requestBoardPort(this.serial, options.anyPort ? null : UNO_USB_FILTERS);
  }

  /** The ports this page may use whose board is plugged in. */
  async present(): Promise<WebSerialPortLike[]> {
    try {
      return ((await this.serial?.getPorts()) ?? []).filter((p) => p.connected !== false);
    } catch {
      return [];
    }
  }

  /**
   * The board chosen before, when it is still plugged in: no chooser (and no click) is needed.
   * `prefer` (the board in use) when it is there, else the remembered board, else the only granted
   * port; null when there is none or several.
   */
  async known(prefer: WebSerialPortLike | null = null): Promise<WebSerialPortLike | null> {
    const ports = await this.present();
    if (prefer && ports.includes(prefer)) return prefer;
    const last = readLastPort(this.storage);
    const same = last ? ports.filter((p) => sameUsbIds(p.getInfo?.(), last)) : [];
    if (same.length === 1) return same[0]!;
    return ports.length === 1 ? ports[0]! : null;
  }

  /**
   * The board of `port` after a break: that port when it is still there, else the one with the same
   * USB ids that came since (a board that is plugged in again gets a new port). `others`: the ports
   * that were there next to it, which are other boards. Null while it is not back.
   */
  async again(port: WebSerialPortLike, others: readonly WebSerialPortLike[]): Promise<WebSerialPortLike | null> {
    const ports = await this.present();
    if (ports.includes(port)) return port;
    const ids = port.getInfo?.();
    const back = ports.filter((p) => {
      const info = p.getInfo?.();
      return !others.includes(p) && info?.usbVendorId === ids?.usbVendorId && info?.usbProductId === ids?.usbProductId;
    });
    return back.length === 1 ? back[0]! : null;
  }

  /** known() prefers this board from now on. */
  remember(port: WebSerialPortLike): void {
    const info = port.getInfo?.();
    if (info?.usbVendorId === undefined) return; // a port without USB ids (Bluetooth) is not worth remembering
    try {
      this.storage?.setItem(LAST_PORT_KEY, JSON.stringify({ vid: info.usbVendorId, pid: info.usbProductId ?? null }));
    } catch {
      // private mode or quota: the chooser simply comes back next time
    }
  }

  /** "Choose another board…": known() no longer prefers the remembered board. */
  forget(): void {
    try {
      this.storage?.removeItem(LAST_PORT_KEY);
    } catch {
      // nothing to forget
    }
  }

  /** Calls `listener` when a board this page may use is plugged in; returns the way to stop. */
  onPlugged(listener: () => void): () => void {
    this.serial?.addEventListener?.('connect', listener);
    return () => this.serial?.removeEventListener?.('connect', listener);
  }
}

interface UsbIds {
  vid: number;
  pid: number | null;
}

function defaultStorage(): PortStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage blocked: the chooser comes back every time
  }
}

function readLastPort(storage: Pick<Storage, 'getItem'> | null): UsbIds | null {
  try {
    const raw = storage?.getItem(LAST_PORT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { vid?: unknown; pid?: unknown };
    return typeof v.vid === 'number' ? { vid: v.vid, pid: typeof v.pid === 'number' ? v.pid : null } : null;
  } catch {
    return null;
  }
}

function sameUsbIds(info: { usbVendorId?: number; usbProductId?: number } | undefined, last: UsbIds): boolean {
  return info?.usbVendorId === last.vid && (info.usbProductId ?? null) === last.pid;
}
