/*
  ZERO1 Smart Board - 56 Servo reacts to the ultrasonic sensor, 10 times
  ----------------------------------------------------------------------
  WHAT IT TEACHES
    - A sensor decides what an actuator does: an automatic barrier.
    - A for loop repeats "measure, decide, move" exactly 10 times, then stops.

  PARTS AND PINS
    - Ultrasonic TRIG .... D3  (keep the sensor plugged in)
    - Ultrasonic ECHO .... D2
    - Servo (SG90) ....... D4  (keep the servo plugged in)

  EXPECTED BEHAVIOUR
    - 10 rounds, one every second: the distance is measured; if an object is
      closer than 10 cm the servo goes to 180 degrees, otherwise to 0 degrees.
      Serial prints e.g. "Round 3: 49.7 cm -> servo 0".
    - After the 10 rounds the servo goes back to 0 degrees and Serial prints
      "Done".
    - In the simulator, move the distance slider under 10 cm while it runs.

  TRY THIS
    - Check forever: move the for loop into loop().
    - Open the barrier slowly (see sketch 58).
*/

#include <Servo.h>

const int TRIG_PIN = 3;
const int ECHO_PIN = 2;
const int SERVO_PIN = 4;
const int LIMIT_CM = 10;

Servo myServo;

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  myServo.attach(SERVO_PIN);
  myServo.write(0);
  Serial.begin(9600);

  for (int i = 1; i <= 10; i++) {
    // Measure: send a 10 microsecond pulse on TRIG, then time the echo
    digitalWrite(TRIG_PIN, LOW);
    delayMicroseconds(2);
    digitalWrite(TRIG_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(TRIG_PIN, LOW);
    long duration = pulseIn(ECHO_PIN, HIGH, 30000);   // microseconds (0 = no echo)
    float distance = duration * 0.0343 / 2;           // centimetres

    // Print the round and the distance
    Serial.print("Round ");
    Serial.print(i);
    Serial.print(": ");
    Serial.print(distance, 1);
    Serial.print(" cm");

    // Decide and move
    if (distance > 0 && distance < LIMIT_CM) {        // > 0: ignore "no echo"
      myServo.write(180);
      Serial.println(" -> servo 180");
    } else {
      myServo.write(0);
      Serial.println(" -> servo 0");
    }
    delay(1000);
  }
  myServo.write(0);   // back to the rest position
  Serial.println("Done");
}

void loop() {
  // The 10 rounds were done in setup(); nothing more happens.
}
