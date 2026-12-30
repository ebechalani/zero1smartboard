#include <Arduino.h>
#line 1 "11_button_toggle.ino"
/*
  ZERO1 Smart Board - 11 Button toggle (with debounce)
  ----------------------------------------------------
  WHAT IT TEACHES
    - One press = one action: each press switches the LED to its other state:
      on, off, on, ...
    - Waiting for the RELEASE with a while loop: the LED changes once per press,
      even if you keep the button down.
    - Debouncing: a real button "bounces" (it flickers between HIGH and LOW for
      a few milliseconds when it moves). A short delay lets it calm down.
    - Remembering things between two runs of loop() with variables.

  PARTS AND PINS
    - Button 1 (A) ....... D7  (pressed = HIGH on the ZERO1 board)
    - Red LED ............ A1

  EXPECTED BEHAVIOUR
    - Press Button 1: the red LED turns on and stays on after you release it.
      Press again: it turns off. And so on.
    - Serial prints one line per press, for example:
        Press #1 -> LED ON
        Press #2 -> LED OFF
    - Holding the button down does not toggle again; only a new press does.

  TRY THIS
    - Remove the two delay(50) lines and press a real button quickly: sometimes
      the LED changes twice for one press. That is the bounce.
    - Use Button 2 to reset pressCount to 0.
*/

const int BUTTON_A = 7;
const int LED_RED = A1;

bool ledOn = false;    // is the LED on at the moment?
int pressCount = 0;    // how many times the button was pressed

#line 37 "11_button_toggle.ino"
void setup();
#line 44 "11_button_toggle.ino"
void loop();
#line 37 "11_button_toggle.ino"
void setup() {
  pinMode(BUTTON_A, INPUT);
  pinMode(LED_RED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Press Button 1 to toggle the red LED");
}

void loop() {
  if (digitalRead(BUTTON_A) == HIGH) {   // the button was just pressed
    pressCount = pressCount + 1;
    Serial.print("Press #");
    Serial.print(pressCount);

    if (ledOn == false) {
      digitalWrite(LED_RED, HIGH);       // it was off: switch it on
      ledOn = true;
      Serial.println(" -> LED ON");
    } else {
      digitalWrite(LED_RED, LOW);        // it was on: switch it off
      ledOn = false;
      Serial.println(" -> LED OFF");
    }

    delay(50);                           // the button bounces: let it calm down
    while (digitalRead(BUTTON_A) == HIGH) {
      delay(10);                         // still held down: wait for the release
    }
    delay(50);                           // it bounces when it is released, too
  }
}

