/*
  ZERO1 Smart Board - 48 Buttons colour the RGB LED
  -------------------------------------------------
  WHAT IT TEACHES
    - Two inputs choose the colour of one output.
    - if / else if / else: three cases, only one of them runs.

  PARTS AND PINS
    - Button 1 (A) ....... D7
    - Button 2 (B) ....... D6
    - RGB LED (NeoPixel) . D9

  EXPECTED BEHAVIOUR
    - While Button 1 is held the RGB LED is red; while Button 2 is held it is
      green; when no button is pressed it is off.
    - If both are pressed, Button 1 wins (it is tested first).

  TRY THIS
    - Show blue when both buttons are pressed (test that case first, with &&).
    - Keep the last colour instead of turning the LED off.
*/

#include <Adafruit_NeoPixel.h>

const int BUTTON_A = 7;
const int BUTTON_B = 6;
const int RGB_PIN = 9;

Adafruit_NeoPixel pixels(1, RGB_PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  pinMode(BUTTON_A, INPUT);
  pinMode(BUTTON_B, INPUT);
  pixels.begin();
  pixels.setBrightness(80);
}

void loop() {
  // Choose the colour ...
  if (digitalRead(BUTTON_A) == HIGH) {
    pixels.setPixelColor(0, pixels.Color(255, 0, 0));   // Button 1: red
  } else if (digitalRead(BUTTON_B) == HIGH) {
    pixels.setPixelColor(0, pixels.Color(0, 255, 0));   // Button 2: green
  } else {
    pixels.setPixelColor(0, pixels.Color(0, 0, 0));     // no button: off
  }

  // ... and send it to the LED
  pixels.show();
  delay(20);
}
