"""
ZERO1 Smart Board - 46 Buttons: short beep and long beep
--------------------------------------------------------
WHAT IT TEACHES
  - An input (a button) that triggers an output (the buzzer).
  - A "beep" is just on, a pause, off: the pause sets the length.
  - Waiting for the button to be RELEASED: one press = one beep, even if
    you keep the button held down.

PARTS AND PINS
  - Button 1 (A) ....... D7  (BUTTON_1)
  - Button 2 (B) ....... D6  (BUTTON_2)
  - Buzzer ............. D8  (BUZZER)

EXPECTED BEHAVIOUR
  - Press Button 1: the buzzer gives ONE short beep (100 ms).
  - Press Button 2: the buzzer gives ONE long beep (1 s).
  - Holding a button does not repeat the beep: release it and press again.
  - Nothing is printed.

TRY THIS
  - Change SHORT_BEEP to 30 for a "click".
  - Send an SOS in Morse code with the two buttons: three short, three long,
    three short.
"""
from machine import Pin
from zero1 import BUTTON_1, BUTTON_2, BUZZER
import time

SHORT_BEEP = 100               # milliseconds
LONG_BEEP = 1000               # milliseconds

button_1 = Pin(BUTTON_1, Pin.IN)
button_2 = Pin(BUTTON_2, Pin.IN)
buzzer = Pin(BUZZER, Pin.OUT)

while True:
    if button_1.value() == 1:          # Button 1: a short beep
        buzzer.on()
        time.sleep_ms(SHORT_BEEP)
        buzzer.off()
        while button_1.value() == 1:
            time.sleep_ms(10)          # still held down: wait for the release

    if button_2.value() == 1:          # Button 2: a long beep
        buzzer.on()
        time.sleep_ms(LONG_BEEP)
        buzzer.off()
        while button_2.value() == 1:
            time.sleep_ms(10)
