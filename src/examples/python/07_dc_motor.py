"""
ZERO1 Smart Board - 07 DC motor on / off
----------------------------------------
WHAT IT TEACHES
  - The DC motor is switched by the motor driver: Pin(MOTOR, Pin.OUT) on =
    motor runs, off = motor stops. On this board it is ON or OFF only (A0 has
    no PWM), so its speed cannot change.
  - A motor is switched exactly like an LED: on, wait, off, wait.

PARTS AND PINS
  - Motor driver IN1 ... A0  (MOTOR; motor on the green "MOTOR" screw terminal)
  - Built-in L LED ..... D13 (LED_BUILTIN), shows when the motor should run

EXPECTED BEHAVIOUR
  - The motor runs for 2 s, stops for 2 s, runs for 2 s, ... starting with ON.
  - The L LED is on while the motor runs.
  - print() shows "Motor ON" / "Motor OFF" at every change.

TRY THIS
  - Change both time.sleep(2) to time.sleep(0.5) for a "shaking" motor.
  - Make the motor run twice as long as it stops.
"""
from machine import Pin
from zero1 import MOTOR, LED_BUILTIN
import time

motor = Pin(MOTOR, Pin.OUT)
l_led = Pin(LED_BUILTIN, Pin.OUT)

while True:
    motor.on()             # the motor runs
    l_led.on()
    print("Motor ON")
    time.sleep(2)

    motor.off()            # the motor stops
    l_led.off()
    print("Motor OFF")
    time.sleep(2)
