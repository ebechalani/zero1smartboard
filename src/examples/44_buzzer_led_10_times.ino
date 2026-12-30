/*
  ZERO1 Smart Board - 44 Beep 10 times with the red LED
  -----------------------------------------------------
  WHAT IT TEACHES
    - A for loop counts the beeps: the same code, repeated exactly 10 times.
    - Two outputs driven together: the LED and the buzzer switch at the same
      moment, so you see and hear every beep.
    - Code in setup() runs only once: the program does its job and stops,
      because loop() is empty.

  PARTS AND PINS
    - Buzzer ............. D8
    - Red LED ............ A1

  EXPECTED BEHAVIOUR
    - 10 times: the red LED lights AND the buzzer sounds for 200 ms, then both
      are off for 300 ms. Afterwards both stay off. Serial prints "Done".

  TRY THIS
    - Light the green LED during the silence instead.
    - Print the number of each beep, or count down on Serial: 10, 9, 8, ... 1.
*/

const int BUZZER = 8;
const int LED_RED = A1;
const int ON_TIME = 200;    // milliseconds of light + sound
const int OFF_TIME = 300;   // milliseconds of rest

void setup() {
  pinMode(BUZZER, OUTPUT);
  pinMode(LED_RED, OUTPUT);
  Serial.begin(9600);

  for (int i = 1; i <= 10; i++) {   // i goes 1, 2, 3, ... 10
    digitalWrite(LED_RED, HIGH);    // light and sound on
    digitalWrite(BUZZER, HIGH);
    delay(ON_TIME);
    digitalWrite(LED_RED, LOW);     // light and sound off
    digitalWrite(BUZZER, LOW);
    delay(OFF_TIME);
  }
  Serial.println("Done");
}

void loop() {
  // Nothing here: everything happened once, in setup().
}
