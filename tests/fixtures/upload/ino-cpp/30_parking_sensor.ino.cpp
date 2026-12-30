#include <Arduino.h>
#line 1 "30_parking_sensor.ino"
/*
  ZERO1 Smart Board - 30 Parking sensor (project)
  -----------------------------------------------
  WHAT IT TEACHES
    - Combining a sensor and two outputs into a real product: the reversing
      radar of a car.
    - Measure, then decide with if / else if / else: far, near, very near.
    - map() turns a distance into a pause: the closer, the faster the beeps.
    - tone(pin, frequency, time) makes a short beep that stops by itself.

  PARTS AND PINS
    - Ultrasonic TRIG .... D3  (external "ULTRASONIC" header; plug it in)
    - Ultrasonic ECHO .... D2
    - Buzzer ............. D8
    - RGB LED (NeoPixel) . D9

  EXPECTED BEHAVIOUR (move the distance slider in the simulator)
    - More than 100 cm: RGB green, silent.
    - Between 30 and 100 cm: RGB orange, short beeps (60 ms, 2000 Hz).
      The beeps get faster as the obstacle gets closer: one beep every
      1000 ms at 100 cm, every 380 ms at 50 cm, every 150 ms at 30 cm.
    - Less than 30 cm: RGB red and a continuous 2000 Hz tone: STOP!
    - No echo (sensor unplugged): RGB dim blue, silent.
    - Serial prints every measurement and the zone, for example
      "Distance: 49.7 cm -> beep every 380 ms".

  TRY THIS
    - Change the two limits, 100 cm and 30 cm.
    - Light the red LED (A1) too when the obstacle is very near.
*/

#include <Adafruit_NeoPixel.h>

const int TRIG_PIN = 3;
const int ECHO_PIN = 2;
const int BUZZER_PIN = 8;
const int RGB_PIN = 9;

Adafruit_NeoPixel pixels(1, RGB_PIN, NEO_GRB + NEO_KHZ800);

#line 41 "30_parking_sensor.ino"
void setup();
#line 50 "30_parking_sensor.ino"
void loop();
#line 41 "30_parking_sensor.ino"
void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pixels.begin();
  pixels.setBrightness(100);
  Serial.begin(9600);
}

void loop() {
  // --- 1. Measure the distance (see 15_ultrasonic_distance) ---
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long duration = pulseIn(ECHO_PIN, HIGH, 30000);   // microseconds, 0 if no echo
  float distance = duration * 0.0343 / 2;           // centimetres

  Serial.print("Distance: ");
  Serial.print(distance, 1);
  Serial.print(" cm -> ");

  // --- 2. Decide: choose the colour and the sound ---
  if (duration == 0) {
    Serial.println("no echo");
    pixels.setPixelColor(0, pixels.Color(0, 0, 60));      // dim blue
    pixels.show();
    noTone(BUZZER_PIN);
    delay(500);
  } else if (distance > 100) {
    Serial.println("clear");
    pixels.setPixelColor(0, pixels.Color(0, 255, 0));     // green
    pixels.show();
    noTone(BUZZER_PIN);
    delay(500);
  } else if (distance > 30) {
    int pause = map(distance, 30, 100, 150, 1000);        // 30 cm -> 150 ms ... 100 cm -> 1000 ms
    Serial.print("beep every ");
    Serial.print(pause);
    Serial.println(" ms");
    pixels.setPixelColor(0, pixels.Color(255, 120, 0));   // orange
    pixels.show();
    tone(BUZZER_PIN, 2000, 60);                           // a 60 ms beep
    delay(pause);
  } else {
    Serial.println("STOP");
    pixels.setPixelColor(0, pixels.Color(255, 0, 0));     // red
    pixels.show();
    tone(BUZZER_PIN, 2000);                               // it sounds until noTone()
    delay(200);
  }
}

