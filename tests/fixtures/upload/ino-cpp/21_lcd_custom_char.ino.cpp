#include <Arduino.h>
#line 1 "21_lcd_custom_char.ino"
/*
  ZERO1 Smart Board - 21 LCD custom characters
  --------------------------------------------
  WHAT IT TEACHES
    - Each LCD character is a grid of 5 x 8 pixels. We can draw our own
      characters (up to 8 of them) with createChar() and show them with write().
    - A drawing is a byte array: one byte per row, one bit per pixel
      (B01110 = pixels off, on, on, on, off).
    - The LCD's built-in font already has a degree symbol at code 223.
    - The temperature comes from the DHT22 sensor, shown with one decimal.

  PARTS AND PINS
    - LCD 16x2 ........... SDA = A4, SCL = A5 (I2C address 0x27)
    - DHT22 .............. D5  (external header; make sure it is plugged in)

  EXPECTED BEHAVIOUR
    - Row 1 shows the temperature with the degree symbol:  Temp: 24.0<deg>C
      (or "Temp: --.-<deg>C" if the sensor is unplugged). It is refreshed every 2 s.
    - Row 2 shows:  I <heart> ZERO1   and the heart beats: it is small for
      500 ms, then big for 500 ms, and so on.

  TRY THIS
    - Draw a smiley: change the bits of bigHeart.
    - Show the humidity on the second row instead of the text.
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

const int DHT_PIN = 5;
const int DEGREE = 223;      // code of the degree symbol in the LCD font

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(DHT_PIN, DHT22);

// A custom character is 8 rows of 5 pixels: 1 = pixel on, 0 = pixel off
byte smallHeart[8] = {
  B00000,
  B00000,
  B01010,
  B01110,
  B00100,
  B00000,
  B00000,
  B00000
};

byte bigHeart[8] = {
  B00000,
  B01010,
  B11111,
  B11111,
  B01110,
  B00100,
  B00000,
  B00000
};

#line 60 "21_lcd_custom_char.ino"
void setup();
#line 71 "21_lcd_custom_char.ino"
void loop();
#line 60 "21_lcd_custom_char.ino"
void setup() {
  lcd.init();
  lcd.backlight();
  lcd.createChar(1, smallHeart);   // store our drawings in the LCD: number 1 ...
  lcd.createChar(2, bigHeart);     // ... and number 2
  dht.begin();

  lcd.setCursor(0, 1);
  lcd.print("I   ZERO1");          // the heart goes in the gap (column 2)
}

void loop() {
  // Row 1: the temperature, for example "Temp: 24.0<deg>C"
  float temperature = dht.readTemperature();
  lcd.setCursor(0, 0);
  lcd.print("Temp: ");
  if (isnan(temperature)) {
    lcd.print("--.-");             // the sensor did not answer
  } else {
    lcd.print(temperature, 1);     // one digit after the point
  }
  lcd.write(DEGREE);               // the degree symbol
  lcd.print("C  ");                // the spaces erase leftovers of a longer number

  // Row 2: two heartbeats (2 s), then the temperature is read again
  for (int i = 0; i < 2; i++) {
    lcd.setCursor(2, 1);
    lcd.write(1);                  // the small heart
    delay(500);
    lcd.setCursor(2, 1);
    lcd.write(2);                  // the big heart
    delay(500);
  }
}

