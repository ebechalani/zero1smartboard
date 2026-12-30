#include <Arduino.h>
#line 1 "04_rgb_rainbow.ino"
/*
  ZERO1 Smart Board - 04 RGB rainbow
  ----------------------------------
  WHAT IT TEACHES
    - The RGB LED is a NeoPixel (WS2812): one data wire, driven by a library.
    - A colour is three numbers from 0 to 255: how much red, green and blue.
    - Mixing: while one colour goes down, the next one goes up. That makes all
      the colours of the rainbow.
    - A for loop changes a number little by little: a smooth change of colour.

  PARTS AND PINS
    - RGB LED (NeoPixel) . D9

  EXPECTED BEHAVIOUR
    - The RGB LED cycles smoothly through the rainbow:
      red -> yellow -> green -> cyan -> blue -> magenta -> red ...
    - One full rainbow takes about 4 s (3 loops of 256 steps, 5 ms per step),
      and it never stops.

  TRY THIS
    - Change delay(5) to delay(20) for a slow, calm rainbow.
    - Change setBrightness(80) to 255 for full power.
    - Remove one of the three for loops: which colours are missing?
*/

#include <Adafruit_NeoPixel.h>

const int RGB_PIN = 9;

// The object that talks to the LED: 1 LED, its pin, its type
Adafruit_NeoPixel pixels(1, RGB_PIN, NEO_GRB + NEO_KHZ800);

#line 33 "04_rgb_rainbow.ino"
void setup();
#line 38 "04_rgb_rainbow.ino"
void loop();
#line 33 "04_rgb_rainbow.ino"
void setup() {
  pixels.begin();              // prepare the LED
  pixels.setBrightness(80);    // 0..255: a soft light is easier on the eyes
}

void loop() {
  // From red to green: red goes down while green goes up (yellow in the middle)
  for (int i = 0; i <= 255; i++) {
    pixels.setPixelColor(0, pixels.Color(255 - i, i, 0));   // choose the colour ...
    pixels.show();                                          // ... and send it to the LED
    delay(5);
  }

  // From green to blue (cyan in the middle)
  for (int i = 0; i <= 255; i++) {
    pixels.setPixelColor(0, pixels.Color(0, 255 - i, i));
    pixels.show();
    delay(5);
  }

  // From blue back to red (magenta in the middle)
  for (int i = 0; i <= 255; i++) {
    pixels.setPixelColor(0, pixels.Color(i, 0, 255 - i));
    pixels.show();
    delay(5);
  }
}

