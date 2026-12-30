#include <Arduino.h>
#line 1 "07_dc_motor.ino"
/*
  ZERO1 Smart Board - 07 DC motor on / off
  ----------------------------------------
  WHAT IT TEACHES
    - The DC motor is switched by the motor driver: pin A0 HIGH = motor runs,
      LOW = motor stops. On this board it is ON or OFF only (A0 has no PWM),
      so analogWrite() cannot change its speed.
    - A motor is switched exactly like an LED: HIGH, wait, LOW, wait.

  PARTS AND PINS
    - Motor driver IN1 ... A0  (motor on the green "MOTOR" screw terminal)
    - Built-in L LED ..... D13 (LED_BUILTIN), shows when the motor should run

  EXPECTED BEHAVIOUR
    - The motor runs for 2 s, stops for 2 s, runs for 2 s, ... starting with ON.
    - The L LED is on while the motor runs.
    - Serial prints "Motor ON" / "Motor OFF" at every change.

  TRY THIS
    - Change both delays to 500 for a "shaking" motor.
    - Make the motor run twice as long as it stops.
*/

const int MOTOR_PIN = A0;

#line 26 "07_dc_motor.ino"
void setup();
#line 32 "07_dc_motor.ino"
void loop();
#line 26 "07_dc_motor.ino"
void setup() {
  pinMode(MOTOR_PIN, OUTPUT);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(MOTOR_PIN, HIGH);     // the motor runs
  digitalWrite(LED_BUILTIN, HIGH);
  Serial.println("Motor ON");
  delay(2000);

  digitalWrite(MOTOR_PIN, LOW);      // the motor stops
  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("Motor OFF");
  delay(2000);
}

