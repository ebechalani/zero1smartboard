#include <Arduino.h>
#line 1 "03_buzzer_melody.ino"
/*
  ZERO1 Smart Board - 03 Buzzer melody
  ------------------------------------
  WHAT IT TEACHES
    - tone(pin, frequency, time) plays one note on the buzzer. A bigger
      frequency is a higher note. The note stops by itself after `time` ms.
    - delay() waits until it is time for the next note.
    - Giving names to numbers: DO, RE, MI are easier to read than 262, 294, 330.
    - A for loop plays each part of the song twice.

  PARTS AND PINS
    - Buzzer ............. D8
      The ZERO1 buzzer is an ACTIVE buzzer: it also sounds when the pin is
      simply HIGH. With tone() you choose the frequency (the pitch) yourself.

  EXPECTED BEHAVIOUR
    - Serial prints "Playing Frere Jacques", then the buzzer plays the 32 notes
      of "Frere Jacques": 4 parts, each one twice, about 13 s in total.
    - Then there is a 2 s pause, and the song starts again.

  TRY THIS
    - Change 350 to 100: the notes become short and jumpy.
    - Write your own song: two lines of code per note, tone() then delay().
*/

const int BUZZER_PIN = 8;

// The notes of the song: their frequencies in hertz (Hz)
const int DO = 262;
const int RE = 294;
const int MI = 330;
const int FA = 349;
const int SOL = 392;
const int LA = 440;
const int LOW_SOL = 196;   // the SOL below DO

#line 37 "03_buzzer_melody.ino"
void setup();
#line 42 "03_buzzer_melody.ino"
void loop();
#line 37 "03_buzzer_melody.ino"
void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("Playing Frere Jacques");

  // Part 1, twice: "Fre-re Jac-ques"
  for (int i = 0; i < 2; i++) {
    tone(BUZZER_PIN, DO, 350);        // the note sounds for 350 ms ...
    delay(400);                       // ... and the next one starts after 400 ms
    tone(BUZZER_PIN, RE, 350);
    delay(400);
    tone(BUZZER_PIN, MI, 350);
    delay(400);
    tone(BUZZER_PIN, DO, 350);
    delay(400);
  }

  // Part 2, twice: "Dor-mez vous?" (the last note is long)
  for (int i = 0; i < 2; i++) {
    tone(BUZZER_PIN, MI, 350);
    delay(400);
    tone(BUZZER_PIN, FA, 350);
    delay(400);
    tone(BUZZER_PIN, SOL, 750);
    delay(800);
  }

  // Part 3, twice: "Son-nez les ma-ti-nes" (the first 4 notes are quick)
  for (int i = 0; i < 2; i++) {
    tone(BUZZER_PIN, SOL, 150);
    delay(200);
    tone(BUZZER_PIN, LA, 150);
    delay(200);
    tone(BUZZER_PIN, SOL, 150);
    delay(200);
    tone(BUZZER_PIN, FA, 150);
    delay(200);
    tone(BUZZER_PIN, MI, 350);
    delay(400);
    tone(BUZZER_PIN, DO, 350);
    delay(400);
  }

  // Part 4, twice: "Ding dang dong"
  for (int i = 0; i < 2; i++) {
    tone(BUZZER_PIN, DO, 350);
    delay(400);
    tone(BUZZER_PIN, LOW_SOL, 350);
    delay(400);
    tone(BUZZER_PIN, DO, 750);
    delay(800);
  }

  delay(2000);                        // pause before playing again
}

