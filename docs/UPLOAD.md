# Upload to board — compiling and flashing from the browser

The **Upload to board** button (header, after *Arduino IDE*) compiles the
student's sketch inside the browser tab and sends it to the ZERO1 board over
the USB cable. No Arduino IDE, no server: everything happens on the student's
computer. This document explains how it works, what it needs, how the teacher
checks it on a real board, and how the compiler is published.

## 1. How it works

```
 sketch (.ino) ──worker──▶ .ino.cpp ─cc1plus.wasm─▶ .s ─avr-as.wasm─▶ .o ─avr-ld.wasm─▶ .elf ─avr-objcopy.wasm─▶ Intel HEX
                                                    (+ core.a, libs/*.a precompiled at build time)
 Intel HEX ──Web Serial (115200 baud, DTR reset)──▶ Optiboot on the ATmega328P: STK500v1, 128-byte pages, read-back verify
```

| Piece | Where | What |
|---|---|---|
| Compiler | `public/toolchain/tools/` (`cc1plus`, `avr-as`, `avr-ld`, `avr-objcopy` as `.wasm` + Emscripten `.mjs` glue) | GCC 7.3.0 and binutils 2.42 for AVR, built to WebAssembly by `tools/avr-toolchain-wasm/` and published as a GitHub release (§5). About 13 MB raw, 4.5 MB gzip; downloaded once and kept in the browser's Cache API. |
| Bundle | `public/toolchain/bundle/` | Arduino AVR core 1.8.6 (`core.a`), the libraries (`libs/*.a`), every header (`headers.bin`), avr-libc and `libgcc` (`sys/`), all precompiled at build time by `tools/build-toolchain-bundle.mjs` with the official `platform.txt` flags minus `-flto`. Sizes and licences in `manifest.json`. |
| Worker | `src/upload/toolchain/worker.ts` | A module Web Worker: downloads the tools with `WebAssembly.compileStreaming` (progress events), keeps the compiled modules, runs one fresh instance per tool call, answers `build` messages. The page never freezes. |
| Build | `src/upload/toolchain/{ino,arduino-build,diagnostics}.ts` | `.ino` → `.cpp` with prototypes and `#line` directives (identical to arduino-cli's output), the four tool calls with the exact `avr-g++ -###` arguments from the bundle manifest, `avr-size`-style sizes, gcc/ld messages mapped to `.ino` lines with plain-English hints. |
| Uploader | `src/upload/serial/` | Intel HEX parser, STK500v1 client, Web Serial adapter: DTR/RTS reset (250 ms low, 100 ms high), one `GET_SYNC` in flight with a 500 ms timeout (Optiboot's LED-flash window), 115200 then 57600 (old ATmegaBOOT), full 0xFF-padded pages, read-back verify, abort, stable error codes. |
| UI | `src/upload/ui/upload-dialog.ts`, `src/upload/upload.css` | The dialog (the Serial Monitor on the real board: §7): *Downloading the compiler* → *Compiling* (with "Sketch uses X bytes (Y%)") → *Choose your board* → *Uploading (page x of y)* → *Done*. Compile errors list the line and a hint and go to the console. |
| API | `src/upload/service.ts`, `src/upload/index.ts` | `detectUploadSupport()`, `UploadService` (`prepare`, `build`, `requestPort`, `upload`), `installUploadButton()`. |

The sketch is compiled without link-time optimisation (the wasm linker has no
LTO plugin), so it is 3–45 % bigger than the Arduino IDE's build (median
+19 %) and behaves identically; the biggest example uses a third of the flash.

### Feature detection

The button is always shown (except in the teacher's review frame). Uploading
works only when **all** of these hold: `navigator.serial` exists (Chrome, Edge,
Opera on Windows, macOS, Linux and ChromeOS), the page is a secure context,
WebAssembly is enabled, module workers work, and `toolchain/manifest.json` was
published with the site (§5). Otherwise a click opens a short dialog that says
why (for example *This browser cannot send a program to the board over USB:
uploading works in Chrome or Edge on a computer.*), what to do instead, and that
the *Arduino IDE* dialog remains the way to the board
(`src/upload/ui/unsupported-dialog.ts`). An earlier version hid the button in
those browsers, and teachers looking in Firefox, Safari or on a tablet could not
find it at all.

## 2. Browser and operating-system support

| | Chrome / Edge / Opera (desktop, ChromeOS) | Firefox | Safari | Phones and tablets |
|---|---|---|---|---|
| Upload to board | **yes** (Chrome ≥ 89) | no (no Web Serial) | no | no (Android Chrome has Web Serial for Bluetooth only: the Upload button says so) |
| Simulator | yes | yes | yes | yes |

Managed school computers and Chromebooks: the administrator may have to allow Web Serial
(Chrome policy `DefaultSerialGuardSetting` = 3, "ask"; 2 blocks it), or
`SerialAllowUsbDevicesForUrls` for the site with the board's ids (`1A86:7523`,
`0403:6001`). A user can block serial ports for one site (Site settings → Serial
ports → Block); Chrome then refuses the chooser at once, without showing it, and
the Upload dialog says *serial ports are blocked for this site* (a chooser closed
in under 250 ms cannot have been closed by a person). An iframe embedding the
simulator needs `allow="serial"`.

### The board chosen before

Web Serial keeps the permission for a port the student chose, so the chooser is
only needed once per board and browser. After compiling, the dialog asks the
service for the **known port** (`UploadService.knownPort()`): among the granted
ports that are still plugged in (`getPorts()`, minus `connected === false`), the
board of the last successful upload (its USB ids are remembered in localStorage
`z1.upload.port`, `rememberPort()`), else the only granted port; with none or
several, the chooser shows as before. A known port is used at once, with the
stage text *Connecting to the board chosen before…* (opening a port needs no user
gesture; only `requestPort()` does). Under **Done** the dialog says that the next
uploads go to this board by itself, with **Choose another board…**
(`forgetPort()`, then the chooser). When the known board fails, the help adds
*This was the board chosen last time. Try again, then pick the board in the
list.*, and **Try again** opens the chooser.

### USB-serial drivers

The ZERO1 board has an FTDI FT232R USB-serial chip (`0403:6001`; on Windows its
hardware id reads `FTDIBUS\COMPORT&VID_0403&PID_6001` and the port *USB Serial
Port (COMx)*); some boards have a WCH CH340 (`1A86:7523`) instead. macOS 13+,
ChromeOS and Linux have the FTDI driver built in. Windows gets it from Windows
Update when it is online, otherwise it needs FTDI's installer: the site ships it
as `public/drivers/CDM212364_Setup.exe` (FTDI CDM 2.12.36.4, unmodified, signed
by FTDI; `BOARD_DRIVER` in `src/upload/ui/upload-dialog.ts`; licence note in
`public/THIRD_PARTY_NOTICES.md` §3), so that it is one click away on a school
network. **A web page cannot install a driver**: the Upload dialog puts the
download in front of the student at the right moment instead:

- on Windows, while this browser has never finished an upload (`z1.upload.done`
  in localStorage), the choose step opens with a **First upload on this
  computer?** box: **⬇ Download the board driver (2 MB)**, then run it (Extract,
  then Install; administrator rights), unplug and replug the board, Choose the
  board…;
- the **My board is not in the list** panel's Windows line has the same button
  (and the CH340 driver link for a CH340 board).

To ship a newer FTDI version: replace the file, and update the file name, version
and SHA-256 in `BOARD_DRIVER` and in the notices. If the Arduino IDE sees the
board, its driver is installed. The table is for the CH340:

| OS | Driver |
|---|---|
| Windows 10 / 11 | usually installed by Windows Update on first plug-in (the port appears as *USB-SERIAL CH340 (COMx)*); otherwise WCH's CH341SER.EXE from <https://www.wch-ic.com/downloads/CH341SER_EXE.html> (needs administrator rights: on school computers, the IT team) |
| macOS 13 or newer | built in |
| macOS 12 and older | WCH driver from <https://www.wch-ic.com/downloads/CH341SER_MAC_ZIP.html> |
| Linux | in the kernel (`ch341`). On Ubuntu, remove `brltty`: it grabs CH340 and FT232R ports, and the board then is in no list. To open the port, the user must be in the `dialout` group (`sudo usermod -aG dialout $USER`, then log out and in): the board is listed without it, but does not open (the dialog adds this to the help on Linux) |
| ChromeOS | built in |

The board chooser lists the usual USB-serial chips of UNO-type boards (every WCH
chip, Arduino, FTDI, CP2102: `UNO_USB_FILTERS` in `src/upload/serial/webserial.ts`).
Before this list, the chooser listed only CH340 `1A86:7523`, CH9102 and two
Arduino ids, and an FTDI ZERO1 board (`0403:6001`) never appeared, although the
Arduino IDE saw it.
When it closes without a board, the Upload dialog opens **My board is not in the
list**: use a data cable and another USB port, what to do when no list opened at
all (serial ports blocked for the site), the driver line for this computer
(Windows: "If the Arduino IDE sees the board, its driver is installed", then the
shipped board driver and the *CH340* link; macOS 13+, ChromeOS: no driver needed;
Linux: remove `brltty`), and **Show every serial port…**, which opens the chooser with
no filter: with the list open, unplug and replug the board, and its entry is the
one that appears (Chrome updates the list live); no new entry means a driver or
cable problem. After an empty chooser the keyboard focus goes to the tips. An open
Arduino IDE does not hide the board (the port is listed, but busy). A port that
does not open within 10 s (a Bluetooth link to an absent device, for example) is
given up with *The port did not open: it is probably not the board*, and Cancel
works while it opens. A web page can neither install a driver
nor see whether one is installed (on Windows, without the driver the board has
no COM port and Web Serial lists nothing): it can only put the download one
click away, on the system the browser reports.

## 3. What the student sees

1. **Upload to board** → the dialog opens and, the first time on this computer,
   downloads the compiler (*Downloading the compiler (once, about 6 MB)*; 3 s on
   a 20 Mbit/s line, then instant from the cache).
2. *Compiling*: 0.3–3 s (slow Chromebooks). Then the Arduino IDE's lines
   *Sketch uses X bytes (Y%) of program storage space* and *Global variables use…*.
3. *Choose your board* → the browser's port chooser opens listing
   *USB-SERIAL CH340* (and Arduino UNO boards); **Connect**.
4. *Uploading (page x of y)* → *Done — the sketch is running on the board*
   (1–3 s for a typical sketch).

Errors are in plain English with a help line, and *Details* shows the raw
compiler or protocol output. Compile errors name the `.ino` line and appear in
the console too. A sketch that compiles in the simulator but not with GCC (a
missing `#include <Servo.h>`, `"text" + number`, ...) is reported at this stage.

## 4. The 10-minute hardware test (teacher, one ZERO1 board)

Needed: a ZERO1 board, a laptop with Chrome or Edge, a USB cable, the site
(or `npm run dev` with the toolchain built, §5), a second person writing down
the times. Everything below was verified only on an emulated board: the
"expect" values are what to compare with.

| Min | Step | Write down |
|---|---|---|
| 0 | Plug in the board. Open the simulator, load *Examples › Blink the red LED*, click **Upload to board**. | The chooser's port name (expect *USB-SERIAL CH340 (COMx)* / `/dev/cu.usbserial-…`), the OS and browser version |
| 1 | Wait for *Done*. Open *Details*. | "bootloader 4.4" (expect 4.4), "115200 baud", the total ms (expect 1–3 s), any "sync … try 2" lines |
| 2 | Look at the board, then press **Open the Serial Monitor**. | The red LED (A1) blinks once per second? *Real board* shows *ON* and *OFF* in the same rhythm? |
| 3 | Load *Buzzer melody*, upload. | Time; the melody plays? |
| 4 | Load *Smart greenhouse* (needs the DHT22 and LCD plugged in), upload. | Time; the LCD shows *T:..C H:..%* and the fan line? The sketch should use about 8,800 bytes |
| 5 | Upload again and **unplug the USB cable** while the pages count up. | Expect *Upload failed* with "Lost the connection to the board" (code PORT) |
| 6 | Disconnect the simulator's Serial Monitor, open the Arduino IDE's on the same port, then click Upload. | Windows: expect "used by another program"; macOS/Linux: expect "No answer from the board — is the Arduino IDE Serial Monitor…". Close the monitor. |
| 7 | Click Upload; while *Connecting to the board…* shows, **press the RESET button** on the board. | Does it still sync? (the manual-reset path) |
| 8 | In the Arduino IDE, upload any sketch the usual way. | Still works? (the bootloader is untouched) |
| 9 | Load *Smart greenhouse* again, Upload, note the compile stage. | First compile ms vs second compile ms (expect < 1 s warm) |
| 10 | On a school Chromebook, repeat steps 0–2. | The chooser works? Times? |

Send the numbers and the *Details* text to the maintainers; anything that
deviates from an "expect" value goes to the issue tracker.

## 5. Building and publishing the compiler

The `.wasm` tools are GPL-3.0 programs: the site ships them together with a
link to their corresponding source (`tools/avr-toolchain-wasm/`, and the
notices page `public/THIRD_PARTY_NOTICES.md` linked from the dialog).

### Publish a toolchain release (once, and after every toolchain change)

The workflow is `.github/workflows/avr-toolchain-wasm.yml` (a copy is kept in
`tools/avr-toolchain-wasm/.github-workflow.yml`; keep the two identical). It runs
when a tag `avr-toolchain-wasm-v…` is pushed, and a release published from the
GitHub website creates and pushes its tag. Use a new version number each time
(v1.0.1, v1.0.2, …): a tag made before a fix still points at the old code.

1. On GitHub: **Releases → Draft a new release → Choose a tag**, type the new tag
   exactly (for example `avr-toolchain-wasm-v1.0.1`), choose **Create new tag on
   publish**, leave the target on `main`, give it a title, and click **Publish
   release** (not *Save draft*: a draft creates no tag, so nothing runs).
2. **Actions → avr-toolchain-wasm** shows a run for that tag. It builds twice in
   Docker (about 20 minutes), checks that both builds are byte-identical, compiles
   a C++ and a C function through all five tools (`tools/avr-toolchain-wasm/test/smoke.mjs`),
   then attaches `*.wasm`, `*.mjs`, `SHA256SUMS` and `SOURCES.txt` to the release
   (it also replaces the release description with its own text).
3. When that run succeeds, **Build, test and deploy to GitHub Pages** starts by
   itself (`workflow_run`), picks up the newest `avr-toolchain-wasm-v*` release
   (`tools/fetch-toolchain.mjs`), verifies `SHA256SUMS`, records the tag in
   `public/toolchain/manifest.json` (`release`) and deploys. Its *Toolchain status*
   step prints `Upload feature ON: <tag>`; a deploy started this way fails instead
   of deploying without the compiler. A deploy started any other way (a push to
   `main`, *Run workflow*) only warns when no usable release exists.

Never turn a release that has its files back into a draft and publish it again:
the newest published release wins, so an empty one would switch Upload off again.
Deleting an old release without files is harmless.

### The site build

`npm run build` runs, in order:

1. `tools/build-toolchain-bundle.mjs`: clones the pinned Arduino core and
   libraries (GitHub, cached in `node_modules/.cache/`), compiles them with the
   native `avr-gcc` 7.3.0 (`apt-get install gcc-avr avr-libc binutils-avr`) into
   `public/toolchain/bundle/`. Without `avr-gcc` it prints a warning and the
   feature is off.
2. `tools/fetch-toolchain.mjs`: the wasm tools from `$ZERO1_TOOLCHAIN_DIR`
   (a local build), `$ZERO1_TOOLCHAIN_URL` / `$ZERO1_TOOLCHAIN_TAG`, or the
   newest release; writes `public/toolchain/manifest.json`. Without a release
   or without the bundle of step 1 it removes the manifest and `tools/`, and
   the build still succeeds (the site then has no compiler of its own).
3. `tsc`, `vite build` (`public/toolchain/` is copied as is; `.gitignore`d),
   `scripts/check-bundle.mjs`.

Local development: `ZERO1_TOOLCHAIN_DIR=/path/to/toolchain/out npm run build`
or `npm run toolchain:bundle && ZERO1_TOOLCHAIN_DIR=… npm run toolchain:fetch`
once, then `npm run dev` (Vite serves `public/` directly; the feature works on
`localhost`, a secure context).

### Other hosts (Vercel)

The repository is also deployed by Vercel, whose build machines have no
`avr-gcc`: its builds have no bundle, hence no `toolchain/` of their own.
`vercel.json` therefore proxies `/toolchain/*` to the GitHub Pages site
(`https://ebechalani.github.io/zero1smartboard/toolchain/*`, an external
rewrite: the browser still sees the Vercel address, so the worker's fetches
stay same-origin). Upload to board then works on the Vercel address too, with
the compiler built and tested by the GitHub deploy; nothing extra to publish.
Before this, the Vercel copy never showed Upload (a teacher used that address).

### Tests

| Command | What |
|---|---|
| `npm test` | Unit tests of the HEX parser, STK500 client (15 failure paths on a fake bootloader), Web Serial adapter, `.ino` preprocessing against arduino-cli golden files, diagnostics, build pipeline; the dialog in happy-dom with a fake service; a quick end-to-end upload of blink into the real Optiboot 4.4 running on avr8js, and the 57600 fallback; the wasm toolchain compiling blink in Node to the pinned HEX (skipped without the toolchain). |
| `npm run test:hardware-sim` | The long emulator suites: full 32 KB images, USB latency, abort/recover; the LCD, DHT and ultrasonic examples compiled by the wasm toolchain against our MIT LiquidCrystal_I2C / NewPing and run on the emulated board, compared with the reference screens and distances. |

### Licences

`public/THIRD_PARTY_NOTICES.md` (served with the site, linked from the dialog)
lists everything shipped: GCC/binutils (GPL-3.0, with the corresponding source
in `tools/avr-toolchain-wasm/`), the Arduino core and Wire/Servo (LGPL-2.1),
NeoPixel (LGPL-3.0), DHT (MIT), Adafruit_Sensor (Apache-2.0), avr-libc (BSD),
and our own MIT `LiquidCrystal_I2C` and `NewPing` (`tools/arduino-libs/`),
which replace the unlicensed / no-derivatives originals with the same API.

## 6. Troubleshooting

| Symptom | Cause | What to do |
|---|---|---|
| No **Upload to board** button | Firefox/Safari/phone; or the site was deployed without a toolchain release; or Web Serial is blocked by policy | Use Chrome or Edge on a computer; check `toolchain/manifest.json` on the site; ask the Chromebook administrator (§2) |
| *Downloading the compiler* never finishes | Slow line, or a proxy blocking `.wasm` files (13 MB) | Wait; try another network; the download resumes from the cache on the next try |
| *The compiler could not start* | The `.wasm` files were not deployed, or an ad-blocker/extension blocks workers | Check `toolchain/tools/cc1plus.wasm` loads; try an incognito window |
| Compile error the simulator did not show | GCC is stricter than the simulator: missing `#include`, `"text" + 5`, `Serial.printf`, 4-argument `tone()` | Follow the hint under the error; fix the sketch |
| *The sketch is too big* | More than 32,256 bytes without LTO | Remove unused libraries or code |
| No port in the chooser | Driver missing (Windows, macOS < 13), `brltty` (Ubuntu), bad cable (charge-only), board not powered, a USB chip not in the list | §2; try another cable/port; **Show every serial port…**; on Linux check `dmesg` for `ch341-uart` / `ftdi_sio` |
| *The browser did not open the list of ports* | Serial ports blocked for the site (Site settings or school policy) | Site settings → Serial ports → Ask (default); on a managed computer, the IT team (§2) |
| *The port did not open: it is probably not the board* (PORT) | A port from **Show every serial port…** that never opens (Bluetooth) | Choose the board's port: the same as in the Arduino IDE |
| *No answer from the board* (NO_ANSWER) | The Arduino IDE Serial Monitor or another tab holds the port; wrong port; the auto-reset did not work | Close the monitor and other tabs; pick *USB-SERIAL CH340*; press RESET on the board while *Connecting…* shows |
| *The board answered, but not like an Arduino bootloader* (NOT_IN_SYNC) | The running sketch prints on Serial and the reset did not happen (DTR not wired) | Press RESET right after clicking *Choose the board*; unplug/replug |
| *…is being used by another program* (PORT) | Another program has the COM port open; on Linux, also a user outside the `dialout` group | Close the Arduino IDE (Serial Monitor/Plotter), other browsers, PuTTY…; on Linux, `sudo usermod -aG dialout $USER` |
| *Lost the connection to the board* (PORT) | Cable pulled, USB hub reset | Replug and upload again (the board holds an incomplete program until then) |
| *This board does not look like an Arduino UNO* (SIGNATURE_MISMATCH) | Another board was chosen | Choose the CH340 port |
| *Verification failed* (VERIFY_FAILED) | Flash write failed, damaged board, bad cable | Retry; another cable; the Arduino IDE gives the same |
| Upload works, the Arduino IDE later says "not in sync" | Unrelated: the IDE's own port selection | Choose the port in the IDE's Tools menu |
| Old Nano-style board with ATmegaBOOT | Handled: the uploader falls back to 57600 baud and the 30,720-byte limit | nothing |

## 7. The Serial Monitor on the real board

The Serial Monitor tab has two sources, each with its own output, and a switch
between them: **Simulation** (what the simulated board prints) and **Real board**
(what the board on the USB cable prints). Before this, the tab showed the
simulation only, also with a board plugged in, and a teacher read the
simulation's values thinking they came from the board.

| Piece | Where | What |
|---|---|---|
| Ports | `src/upload/serial/board-ports.ts` | `BoardPorts`: the chooser, the ports granted earlier, the board used last (§2). One instance for Upload and the Serial Monitor, so the student picks the board once, whichever asks first. |
| Line | `src/upload/serial/board-serial.ts` | `BoardSerial`: opens the port, resets the board (DTR, like opening the Arduino IDE's monitor, so the output starts with `setup()`), reads UTF-8 text, sends what the student types, waits for a pulled cable. No DOM. |
| UI | `src/ui/serial-monitor.ts` | The switch, the row with the state, the speed and **Connect the board…** / **Disconnect**, one output per source, the send box for the one that is shown. |

Rules:

- **When it connects.** On Connect, or when the real board's output comes on screen
  and the board was chosen before (no click, no chooser). It then stays connected,
  also while another tab is shown, until **Disconnect**, an upload or the end of the
  page. After **Disconnect** nothing connects by itself until Connect, or an upload
  of a sketch that prints.
- **The Arduino IDE.** It cannot open a port the page holds, so its button in the
  header disconnects like **Disconnect** (`BoardSerial.release()`), and the row says
  that the IDE can use the board now.
- **Another board.** While nothing is connected, the row offers **Choose another
  board…**, which always brings the chooser. With several boards plugged in, the
  monitor stays with its own: the one it read last, or the one of the last upload.
- **Speed.** It starts with the number in the program's `Serial.begin(…)`, looked up
  each time the real board's output comes on screen, and can be changed; an upload
  sets it to the uploaded sketch's. `detectBaud()` skips comments and other objects'
  `begin()` and knows constants (`#define BAUD 115200`); when it finds no number, the
  speed stays as it is. The wrong speed shows unreadable characters (`\uFFFD`). On
  some systems the browser reports framing or parity errors instead, or nothing but
  breaks when the line is much faster than the sketch (115200 for 9600). They count the
  same; breaks from the fourth in a row, as eight characters each, because the browser
  makes one or two out of a whole line of text. With a quarter or more of them, a line
  says to set the speed to the sketch's.
- **Upload.** A serial port has one owner at a time. The dialog borrows the port
  (`UploadMonitor.lend()`) and gives it back in every case (`takeBack()`); after a
  successful upload of a sketch with `Serial.begin()` the monitor shows the real
  board, and **Done** offers **Open the Serial Monitor**.
- **Run** is the simulation: the monitor turns to it, unless the tab is open and shows
  the connected board.
- **The cable.** When it is pulled, the output says so, and the line comes back when
  the board is plugged in again, also when it was pulled during an upload, and never
  with another board that is plugged in too. Chrome hands out a new port object then
  (`BoardPorts.again()` knows it by its USB ids), and on macOS, Linux and ChromeOS it
  forgets a board whose USB chip has no serial number (most CH340): the row then asks
  to connect it again, and Connect brings the chooser unless the board itself is back.
  What is picked there is taken, whatever was plugged in or pulled meanwhile. A
  connection that breaks three times within seconds stops with a message.
- **A port that hangs.** Closing waits 3 seconds at most, so that an upload can go on.
  An `open()` that was given up is waited for before the next one: Chrome refuses a
  second `open()` while the first is under way.
- **Errors.** A port held by another program (the Arduino IDE's Serial Monitor)
  says which one to close. Browsers without Web Serial say to use Chrome or Edge.
- **Fast boards.** Text is shown in batches (every 40 ms), the last 5000 lines are
  kept, and a line without an end is cut after 2000 characters on screen.

The teacher's review frame shows the simulation only.

Tests: `tests/board-serial.test.ts` (the line, on a fake port and against the real
Optiboot and a compiled sketch in the emulator), `tests/serial-monitor-board.test.ts`
(the tab), `tests/app-board-serial.test.ts` (Run, Upload and the tab together).
On a real board: load *Show the light level on the Serial Monitor*, upload, press
**Open the Serial Monitor**, cover the LDR: the numbers follow the hand.
