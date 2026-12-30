"""
ZERO1 Smart Board - 32 Reaction game
------------------------------------
WHAT IT TEACHES
  - A small game is a list of steps: wait for START, count down, wait a
    random time, GO, measure the reaction time.
  - Waiting for a button with a small while loop.
  - random.randint(a, b) gives a different number every time.
  - Measuring a duration with time.ticks_ms(): time.ticks_diff(stop, start).

PARTS AND PINS
  - Button 1 (A) ....... D7  (BUTTON_1) START
  - Button 2 (B) ....... D6  (BUTTON_2) REACT
  - 7-segment .......... DATA D12, LATCH D11, CLOCK D10
  - Buzzer ............. D8  (BUZZER)
  - Red LED ............ A1  (LED_RED)
  - Green LED .......... A2  (LED_GREEN)

EXPECTED BEHAVIOUR
  1. print() shows "Press Button 1 to start..." and the display is blank.
  2. Press Button 1: the display counts 3, 2, 1 (one per second, short beep each).
  3. The display goes blank for a random time between 1 and 3 s.
     If Button 2 is already down at the end of that time: the red LED lights
     for 1.5 s, a low tone sounds, print() shows "Too early! You lose this
     round." and the game returns to step 1.
  4. GO: the green LED lights and a beep sounds. Press Button 2 as fast as
     you can.
  5. print() shows "Your reaction time: 312 ms" (your value), and the game
     returns to step 1.

TRY THIS
  - Show the reaction time on the LCD.
  - Keep the best time in a variable and print "New record!".
"""
from machine import Pin
from zero1 import BUTTON_1, BUTTON_2, LED_RED, LED_GREEN, Buzzer, SevenSegment
import random
import time

start_button = Pin(BUTTON_1, Pin.IN)
react_button = Pin(BUTTON_2, Pin.IN)
red = Pin(LED_RED, Pin.OUT)
green = Pin(LED_GREEN, Pin.OUT)
buzzer = Buzzer()
display = SevenSegment()

print("REACTION GAME")
print("When the green LED lights, press Button 2 as fast as you can!")

while True:
    # --- 1. The display is blank; wait for the START button ---
    display.clear()
    print("Press Button 1 to start...")
    while start_button.value() == 0:
        pass                               # not pressed yet: keep checking
    random.seed(time.ticks_ms())           # nobody presses at the same millisecond twice

    # --- 2. Count down 3, 2, 1 with a short beep at each number ---
    for n in range(3, 0, -1):
        display.show(n)
        buzzer.tone(800, 100)
        time.sleep(1)

    # --- 3. Blank again, and wait a random time between 1 and 3 s ---
    display.clear()
    time.sleep_ms(random.randint(1000, 3000))

    if react_button.value() == 1:
        # --- Button 2 is already down: too early! ---
        print("Too early! You lose this round.")
        red.on()
        buzzer.tone(200, 500)
        time.sleep(1.5)
        red.off()
    else:
        # --- 4. GO! The stopwatch starts and stops at Button 2 ---
        green.on()
        buzzer.tone(1500, 150)
        start = time.ticks_ms()
        while react_button.value() == 0:
            pass                           # not pressed yet: keep checking
        reaction = time.ticks_diff(time.ticks_ms(), start)
        green.off()

        # --- 5. The result ---
        print("Your reaction time:", reaction, "ms")
        time.sleep(1)
