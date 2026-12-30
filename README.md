# Showdown

Rock, paper, scissors in the browser, against a computer that plays at random or learns your habits. Features drawn icons, a countdown, an animated result window after every round and a first-to-3 match score.

**Built for:** Workora Game Development, Task 2 (Rock Paper Scissors Game)

**Play it:** YOUR GITHUB PAGES LINK WILL BE ADDED HERE

![Showdown in a browser](screenshot.png)

## What it does

- Three move buttons with drawn icons, and the keys R, P and S.
- A random computer, or a clever one that plays against the move you choose most.
- Both hands bob three times before the moves are shown, like the real count.
- An animated result window after every round, and a match to 3 round wins with a score and draws.
- A list of the rounds so far, newest first.

## Running it locally

You need Node.js 20 or newer for the small web server and the checks. There is nothing to install with npm.

1. In this folder, run `node serve.mjs`.
2. Open http://localhost:8080 in your browser.
3. Choose a move with the buttons or the keys R, P and S.
4. Start a new match using the New Match button.
5. Run the checks using `node check.mjs`.

## How I checked it

- Ran `node check.mjs` and successfully passed all 18 checks.
- Tested all three move buttons and keyboard controls (R, P and S) manually.
- Tested both random and clever computer modes.
- Verified the animations, countdown, result window, score tracking and match completion in the browser.

## What this project taught me

Through this project, I learned how to develop an interactive Rock Paper Scissors game using HTML, CSS and JavaScript. I learned about JavaScript game logic, event handling, keyboard controls, computer decision-making and score tracking. The most challenging part was implementing the clever computer mode and connecting the game logic with the user interface. In the future, I would like to improve the game with more interactive features and animations.