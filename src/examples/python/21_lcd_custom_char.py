"""
ZERO1 Smart Board - 21 LCD custom characters
--------------------------------------------
WHAT IT TEACHES
  - Each LCD character is a grid of 5 x 8 dots. We can draw our own
    characters (up to 8 of them) with lcd.custom_char() and show them with
    lcd.putchar(chr(number)).
  - A drawing is a list of 8 numbers: one per row, one bit per dot
    (0b01110 = dots off, on, on, on, off).
  - The LCD's built-in font already has a degree symbol at code 223: chr(223).
  - The temperature comes from the DHT22 sensor, shown with one decimal.
    sensor.measure() reads the sensor; try / except OSError catches a sensor
    that does not answer.

PARTS AND PINS
  - LCD 16x2 ........... SDA = A4, SCL = A5 (I2C address 0x27)
  - DHT22 .............. D5  (DHT_PIN, external header; make sure it is plugged in)

EXPECTED BEHAVIOUR
  - Row 1 shows the temperature with the degree symbol:  Temp: 24.0<deg>C
    (or "Temp: --.-<deg>C" if the sensor is unplugged). It is refreshed every 2 s.
  - Row 2 shows:  I <heart> ZERO1   and the heart beats: it is small for
    500 ms, then big for 500 ms, and so on.

TRY THIS
  - Draw a smiley: change the bits of big_heart.
  - Show the humidity on the second row instead of the text.
"""
import dht
from machine import Pin
from zero1 import LCD, DHT_PIN
import time

DEGREE = 223               # code of the degree symbol in the LCD font

lcd = LCD()
sensor = dht.DHT22(Pin(DHT_PIN))

# A custom character is 8 rows of 5 dots: 1 = dot on, 0 = dot off
small_heart = [
    0b00000,
    0b00000,
    0b01010,
    0b01110,
    0b00100,
    0b00000,
    0b00000,
    0b00000,
]

big_heart = [
    0b00000,
    0b01010,
    0b11111,
    0b11111,
    0b01110,
    0b00100,
    0b00000,
    0b00000,
]

lcd.custom_char(1, small_heart)    # store our drawings in the LCD: number 1 ...
lcd.custom_char(2, big_heart)      # ... and number 2

lcd.move_to(0, 1)
lcd.putstr("I   ZERO1")            # the heart goes in the gap (column 2)

while True:
    # Row 1: the temperature, for example "Temp: 24.0<deg>C"
    lcd.move_to(0, 0)
    lcd.putstr("Temp: ")
    try:
        sensor.measure()
    except OSError:
        lcd.putstr("--.-")                          # the sensor did not answer
    else:
        lcd.putstr(f"{sensor.temperature():.1f}")   # one digit after the point
    lcd.putchar(chr(DEGREE))                        # the degree symbol
    lcd.putstr("C  ")                               # the spaces erase leftovers of a longer number

    # Row 2: two heartbeats (2 s), then the temperature is read again
    for _ in range(2):
        lcd.move_to(2, 1)
        lcd.putchar(chr(1))                         # the small heart
        time.sleep(0.5)
        lcd.move_to(2, 1)
        lcd.putchar(chr(2))                         # the big heart
        time.sleep(0.5)
