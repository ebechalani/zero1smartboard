#include <Arduino.h>
#line 1 "31_greenhouse.ino"
/*
  ZERO1 Smart Board - 31 Smart greenhouse (project)
  -------------------------------------------------
  WHAT IT TEACHES
    - An automatic system does four things, again and again: measure (DHT22),
      decide (thresholds), act (fan and alarm), inform (LCD and Serial).
    - Several cases with if / else if / else: only one of them runs.

  PARTS AND PINS
    - DHT22 .............. D5  (external header; plug it in)
    - LCD 16x2 ........... SDA = A4, SCL = A5 (I2C address 0x27)
    - Motor driver IN1 ... A0  (the DC motor plays the role of the fan)
    - Red LED ............ A1  (alarm)

  EXPECTED BEHAVIOUR (move the DHT temperature slider in the simulator)
    - LCD row 1:  T:24.0C H:55%      (temperature and humidity, every 2 s)
    - Temperature 28 C or less:   row 2 "OK: fan OFF",     motor stopped, LED off.
    - Above 28 C:                 row 2 "Warm: fan ON",    motor running.
    - Above 35 C:                 row 2 "TOO HOT! Fan ON", motor running and
                                  the red LED blinks (250 ms on, 250 ms off).
    - Sensor unplugged:           "Sensor error!" / "Check the DHT22", motor stopped.
    - Every 2 s Serial prints a line such as  T=24.0C  H=55%  fan=OFF

  TRY THIS
    - Change the two limits, 28 and 35.
    - Sound the buzzer (D8) during the alarm.
*/

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <DHT.h>

const int DHT_PIN = 5;
const int FAN_PIN = A0;      // the motor driver input
const int LED_RED = A1;

LiquidCrystal_I2C lcd(0x27, 16, 2);
DHT dht(DHT_PIN, DHT22);

#line 40 "31_greenhouse.ino"
void setup();
#line 51 "31_greenhouse.ino"
void loop();
#line 40 "31_greenhouse.ino"
void setup() {
  pinMode(FAN_PIN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  Serial.begin(9600);
  dht.begin();
  lcd.init();
  lcd.backlight();
  lcd.print("Smart greenhouse");
  delay(1000);               // show the title for a second
}

void loop() {
  // --- 1. Measure ---
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();

  lcd.clear();
  if (isnan(temperature)) {    // no answer from the sensor
    digitalWrite(FAN_PIN, LOW);
    lcd.print("Sensor error!");
    lcd.setCursor(0, 1);
    lcd.print("Check the DHT22");
    Serial.println("Sensor error: no answer from the DHT22");
    delay(2000);
  } else {
    // --- 2. Inform: row 1 of the LCD and Serial, for example T:24.0C H:55% ---
    lcd.print("T:");
    lcd.print(temperature, 1);
    lcd.print("C H:");
    lcd.print(humidity, 0);
    lcd.print("%");
    lcd.setCursor(0, 1);

    Serial.print("T=");
    Serial.print(temperature, 1);
    Serial.print("C  H=");
    Serial.print(humidity, 0);
    Serial.print("%  ");

    // --- 3. Decide and act: row 2 of the LCD, the fan and the alarm ---
    if (temperature > 35) {                // too hot: fan and alarm
      digitalWrite(FAN_PIN, HIGH);
      lcd.print("TOO HOT! Fan ON");
      Serial.println("fan=ON  ALARM");
      for (int i = 0; i < 4; i++) {        // the red LED blinks 4 times: 2 s
        digitalWrite(LED_RED, HIGH);
        delay(250);
        digitalWrite(LED_RED, LOW);
        delay(250);
      }
    } else if (temperature > 28) {         // warm: fan
      digitalWrite(FAN_PIN, HIGH);
      lcd.print("Warm: fan ON");
      Serial.println("fan=ON");
      delay(2000);
    } else {                               // all is well
      digitalWrite(FAN_PIN, LOW);
      lcd.print("OK: fan OFF");
      Serial.println("fan=OFF");
      delay(2000);
    }
  }
}

