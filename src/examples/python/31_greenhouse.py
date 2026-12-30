"""
ZERO1 Smart Board - 31 Smart greenhouse
---------------------------------------
WHAT IT TEACHES
  - An automatic system does four things, again and again: measure (DHT22),
    decide (thresholds), act (fan and alarm), inform (LCD and Serial Monitor).
  - Several cases with if / elif / else: only one of them runs.
  - try / except OSError around sensor.measure(): a sensor that does not
    answer is not a crash.

PARTS AND PINS
  - DHT22 .............. D5  (DHT_PIN, external header; plug it in)
  - LCD 16x2 ........... SDA = A4, SCL = A5 (I2C address 0x27)
  - Motor driver IN1 ... A0  (MOTOR; the DC motor plays the role of the fan)
  - Red LED ............ A1  (LED_RED, alarm)

EXPECTED BEHAVIOUR
  (move the DHT temperature slider in the simulator)
  - At start the LCD shows "Smart greenhouse" for 1 s.
  - LCD row 1:  T:24.0C H:55%      (temperature and humidity, every 2 s)
  - Temperature 28 C or less:   row 2 "OK: fan OFF",     motor stopped, LED off.
  - Above 28 C:                 row 2 "Warm: fan ON",    motor running.
  - Above 35 C:                 row 2 "TOO HOT! Fan ON", motor running and
                                the red LED blinks (250 ms on, 250 ms off).
  - Sensor unplugged:           "Sensor error!" / "Check the DHT22", motor stopped.
  - Every 2 s print() shows a line such as  T=24.0C  H=55%  fan=OFF

TRY THIS
  - Change the two limits, 28 and 35.
  - Sound the buzzer (Buzzer()) during the alarm.
"""
import dht
from machine import Pin
from zero1 import DHT_PIN, MOTOR, LED_RED, LCD
import time

sensor = dht.DHT22(Pin(DHT_PIN))
fan = Pin(MOTOR, Pin.OUT)            # the motor driver input
alarm = Pin(LED_RED, Pin.OUT)
lcd = LCD()

lcd.putstr("Smart greenhouse")
time.sleep(1)                        # show the title for a second

while True:
    lcd.clear()
    try:
        sensor.measure()
    except OSError:                  # no answer from the sensor
        fan.off()
        lcd.putstr("Sensor error!")
        lcd.move_to(0, 1)
        lcd.putstr("Check the DHT22")
        print("Sensor error: no answer from the DHT22")
        time.sleep(2)
    else:
        t = sensor.temperature()
        h = sensor.humidity()

        # Row 1 of the LCD: T:24.0C H:55%
        lcd.putstr(f"T:{t:.1f}C H:{h:.0f}%")
        lcd.move_to(0, 1)

        # Row 2, the fan and the alarm
        if t > 35:                   # too hot: fan and alarm
            fan.on()
            lcd.putstr("TOO HOT! Fan ON")
            print(f"T={t:.1f}C  H={h:.0f}%  fan=ON  ALARM")
            for _ in range(4):       # the red LED blinks 4 times: 2 s
                alarm.on()
                time.sleep(0.25)
                alarm.off()
                time.sleep(0.25)
        elif t > 28:                 # warm: fan
            fan.on()
            lcd.putstr("Warm: fan ON")
            print(f"T={t:.1f}C  H={h:.0f}%  fan=ON")
            time.sleep(2)
        else:                        # all is well
            fan.off()
            lcd.putstr("OK: fan OFF")
            print(f"T={t:.1f}C  H={h:.0f}%  fan=OFF")
            time.sleep(2)
