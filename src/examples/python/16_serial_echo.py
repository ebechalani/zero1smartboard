"""
ZERO1 Smart Board - 16 Serial echo and commands
-----------------------------------------------
WHAT IT TEACHES
  - The Serial Monitor works in both directions: the board can also READ
    what you type.
  - input() waits until you send one whole line and gives it as text; the
    Serial Monitor also shows the line you typed.
  - strip() removes the spaces around the text.
  - Comparing texts with == and choosing with if / elif / else.

PARTS AND PINS
  - Serial Monitor ..... USB (9600 baud). Python mode sends "Newline" at the
    end of every line.
  - Red LED ............ A1  (LED_RED)

EXPECTED BEHAVIOUR
  - At start print() shows: Type 'on' or 'off' and press Send
  - Type on   -> shows "on", "You typed: on", then "Red LED is ON", the red LED lights.
  - Type off  -> shows "off", "You typed: off", then "Red LED is OFF", the LED goes off.
  - Type hello -> shows "hello", "You typed: hello", then
    "Unknown command. Try 'on' or 'off'."

TRY THIS
  - Type ON in capital letters: what happens? Write command.strip().lower()
    instead of command.strip() and try again.
  - Add a "blink" command that blinks the LED 3 times.
  - Add "green on" / "green off" for the green LED (LED_GREEN).
"""
from machine import Pin
from zero1 import LED_RED

led = Pin(LED_RED, Pin.OUT)
print("Type 'on' or 'off' and press Send")

while True:
    command = input()              # waits for one line
    command = command.strip()      # removes the spaces around the text
    print("You typed:", command)

    if command == "on":
        led.on()
        print("Red LED is ON")
    elif command == "off":
        led.off()
        print("Red LED is OFF")
    else:
        print("Unknown command. Try 'on' or 'off'.")
