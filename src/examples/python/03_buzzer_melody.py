"""
ZERO1 Smart Board - 03 Buzzer melody
------------------------------------
WHAT IT TEACHES
  - buzzer.tone(frequency, ms) plays one note on the buzzer. A bigger
    frequency is a higher note. The note stops by itself after ms milliseconds.
  - time.sleep_ms() waits until it is time for the next note.
  - Giving names to numbers: DO, RE, MI are easier to read than 262, 294, 330.
  - A for loop plays each part of the song twice.

PARTS AND PINS
  - Buzzer ............. D8  (BUZZER)
    The ZERO1 buzzer is an ACTIVE buzzer: it also sounds when the pin is
    simply on. With buzzer.tone() you choose the frequency (the pitch) yourself.

EXPECTED BEHAVIOUR
  - print() shows "Playing Frere Jacques", then the buzzer plays the 32 notes
    of "Frere Jacques": 4 parts, each one twice, about 13 s in total.
  - Then there is a 2 s pause, and the song starts again.

TRY THIS
  - Change 350 to 100: the notes become short and jumpy.
  - Write your own song: two lines of code per note, tone() then sleep_ms().
"""
from zero1 import Buzzer
import time

# The notes of the song: their frequencies in hertz (Hz)
DO = 262
RE = 294
MI = 330
FA = 349
SOL = 392
LA = 440
LOW_SOL = 196              # the SOL below DO

buzzer = Buzzer()

while True:
    print("Playing Frere Jacques")

    # Part 1, twice: "Fre-re Jac-ques"
    for _ in range(2):
        buzzer.tone(DO, 350)       # the note sounds for 350 ms ...
        time.sleep_ms(400)         # ... and the next one starts after 400 ms
        buzzer.tone(RE, 350)
        time.sleep_ms(400)
        buzzer.tone(MI, 350)
        time.sleep_ms(400)
        buzzer.tone(DO, 350)
        time.sleep_ms(400)

    # Part 2, twice: "Dor-mez vous?" (the last note is long)
    for _ in range(2):
        buzzer.tone(MI, 350)
        time.sleep_ms(400)
        buzzer.tone(FA, 350)
        time.sleep_ms(400)
        buzzer.tone(SOL, 750)
        time.sleep_ms(800)

    # Part 3, twice: "Son-nez les ma-ti-nes" (the first 4 notes are quick)
    for _ in range(2):
        buzzer.tone(SOL, 150)
        time.sleep_ms(200)
        buzzer.tone(LA, 150)
        time.sleep_ms(200)
        buzzer.tone(SOL, 150)
        time.sleep_ms(200)
        buzzer.tone(FA, 150)
        time.sleep_ms(200)
        buzzer.tone(MI, 350)
        time.sleep_ms(400)
        buzzer.tone(DO, 350)
        time.sleep_ms(400)

    # Part 4, twice: "Ding dang dong"
    for _ in range(2):
        buzzer.tone(DO, 350)
        time.sleep_ms(400)
        buzzer.tone(LOW_SOL, 350)
        time.sleep_ms(400)
        buzzer.tone(DO, 750)
        time.sleep_ms(800)

    time.sleep(2)                  # pause before playing again
