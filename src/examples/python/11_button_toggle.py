"""
ZERO1 Smart Board - 11 Button toggle (debounce)
-----------------------------------------------
WHAT IT TEACHES
  - One press = one action: each press switches the LED to its other state:
    on, off, on, ...
  - Waiting for the RELEASE with a small while loop: the LED changes once per
    press, even if you keep the button down.
  - Debouncing: a real button "bounces" (it flickers between 1 and 0 for a few
    milliseconds when it moves). A short pause lets it calm down.
  - Remembering things between two rounds of the while True loop in variables.

PARTS AND PINS
  - Button 1 (A) ....... D7  (BUTTON_1; pressed = 1 on the ZERO1 board)
  - Red LED ............ A1  (LED_RED)

EXPECTED BEHAVIOUR
  - Press Button 1: the red LED turns on and stays on after you release it.
    Press again: it turns off. And so on.
  - print() shows one line per press, for example:
      Press #1 -> LED ON
      Press #2 -> LED OFF
  - Holding the button down does not toggle again; only a new press does.

TRY THIS
  - Remove the two time.sleep_ms(50) lines and press a real button quickly:
    sometimes the LED changes twice for one press. That is the bounce.
  - Use Button 2 to reset press_count to 0.
"""
from machine import Pin
from zero1 import BUTTON_1, LED_RED
import time

button = Pin(BUTTON_1, Pin.IN)
led = Pin(LED_RED, Pin.OUT)

led_on = False             # is the LED on at the moment?
press_count = 0            # how many times the button was pressed

print("Press Button 1 to toggle the red LED")

while True:
    if button.value() == 1:                      # the button was just pressed
        press_count = press_count + 1

        if led_on == False:
            led.on()                             # it was off: switch it on
            led_on = True
            print(f"Press #{press_count} -> LED ON")
        else:
            led.off()                            # it was on: switch it off
            led_on = False
            print(f"Press #{press_count} -> LED OFF")

        time.sleep_ms(50)                        # the button bounces: let it calm down
        while button.value() == 1:
            time.sleep_ms(10)                    # still held down: wait for the release
        time.sleep_ms(50)                        # it bounces when it is released, too
