#include <Arduino.h>
#line 1 "32_reaction_game.ino"
/*
  ZERO1 Smart Board - 32 Reaction game (project)
  ----------------------------------------------
  WHAT IT TEACHES
    - A small game is a list of steps: wait for START, count down, wait a
      random time, GO, measure the reaction time.
    - Waiting for a button with a while loop.
    - random(min, max) gives a different number every time.
    - Measuring a duration with millis(): the time at the end minus the time
      at the start.

  PARTS AND PINS
    - Button 1 (A) ....... D7  START
    - Button 2 (B) ....... D6  REACT
    - 7-segment .......... DATA D12, LATCH D11, CLOCK D10
    - Buzzer ............. D8
    - Red LED ............ A1
    - Green LED .......... A2

  EXPECTED BEHAVIOUR
    1. Serial prints "Press Button 1 to start..." and the display is blank.
    2. Press Button 1: the display counts 3, 2, 1 (one per second, short beep each).
    3. The display goes blank for a random time between 1 and 3 s.
       If Button 2 is already down at the end of that time: the red LED lights
       for 1.5 s, a low tone sounds, Serial prints "Too early! You lose this
       round." and the game returns to step 1.
    4. GO: the green LED lights and a beep sounds. Press Button 2 as fast as
       you can.
    5. Serial prints "Your reaction time: 312 ms" (your value), and the game
       returns to step 1.

  TRY THIS
    - Show the reaction time on the LCD.
    - Keep the best time in a variable and print "New record!".
*/

const int BUTTON_A = 7;      // START button
const int BUTTON_B = 6;      // REACT button
const int BUZZER_PIN = 8;
const int LED_RED = A1;
const int LED_GREEN = A2;
const int DATA_PIN = 12;
const int LATCH_PIN = 11;
const int CLOCK_PIN = 10;

// Segment patterns: blank, 1, 2, 3 (see 05_seven_segment_counter)
const byte DIGITS[4] = { 0x00, 0x06, 0x5B, 0x4F };

#line 49 "32_reaction_game.ino"
void setup();
#line 63 "32_reaction_game.ino"
void loop();
#line 49 "32_reaction_game.ino"
void setup() {
  pinMode(BUTTON_A, INPUT);
  pinMode(BUTTON_B, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  pinMode(LED_GREEN, OUTPUT);
  pinMode(DATA_PIN, OUTPUT);
  pinMode(LATCH_PIN, OUTPUT);
  pinMode(CLOCK_PIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("REACTION GAME");
  Serial.println("When the green LED lights, press Button 2 as fast as you can!");
}

void loop() {
  // --- 1. The display is blank; wait for the START button ---
  digitalWrite(LATCH_PIN, LOW);
  shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, DIGITS[0]);
  digitalWrite(LATCH_PIN, HIGH);

  Serial.println("Press Button 1 to start...");
  while (digitalRead(BUTTON_A) == LOW) {
    // not pressed yet: keep checking
  }
  randomSeed(millis());   // nobody presses at the same millisecond twice

  // --- 2. Count down 3, 2, 1 with a short beep at each number ---
  for (int n = 3; n >= 1; n--) {
    digitalWrite(LATCH_PIN, LOW);
    shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, DIGITS[n]);
    digitalWrite(LATCH_PIN, HIGH);
    tone(BUZZER_PIN, 800, 100);
    delay(1000);
  }

  // --- 3. Blank again, and wait a random time between 1 and 3 s ---
  digitalWrite(LATCH_PIN, LOW);
  shiftOut(DATA_PIN, CLOCK_PIN, MSBFIRST, DIGITS[0]);
  digitalWrite(LATCH_PIN, HIGH);
  delay(random(1000, 3000));

  if (digitalRead(BUTTON_B) == HIGH) {
    // --- Button 2 is already down: too early! ---
    Serial.println("Too early! You lose this round.");
    digitalWrite(LED_RED, HIGH);
    tone(BUZZER_PIN, 200, 500);
    delay(1500);
    digitalWrite(LED_RED, LOW);
  } else {
    // --- 4. GO! The stopwatch starts and stops at Button 2 ---
    digitalWrite(LED_GREEN, HIGH);
    tone(BUZZER_PIN, 1500, 150);
    unsigned long start = millis();
    while (digitalRead(BUTTON_B) == LOW) {
      // not pressed yet: keep checking
    }
    unsigned long reaction = millis() - start;
    digitalWrite(LED_GREEN, LOW);

    // --- 5. The result ---
    Serial.print("Your reaction time: ");
    Serial.print(reaction);
    Serial.println(" ms");
    delay(1000);
  }
}

