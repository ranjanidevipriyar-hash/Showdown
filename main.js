import {
  cpuPick,
  explain,
  newMatch,
  playRound,
  smartPick,
  WINS_NEEDED
} from './game.js';

const $ = (selector) => document.querySelector(selector);
const dialog = $('#result');
const moveButtons = [...document.querySelectorAll('.move')];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const random = seededRandom(
  new URLSearchParams(window.location.search).get('seed')
);

let match = newMatch();
let busy = false;

async function choose(you) {
  if (busy || match.winner) return;

  busy = true;
  setButtons(false);

  await countIn();

  const cpu = $('#mode').value === 'clever'
    ? smartPick(match.history, random)
    : cpuPick(random);

  match = playRound(match, you, cpu);

  const round = match.history[match.history.length - 1];

  showHand('#you-hand', you, round.result === 'you', round.result === 'cpu');
  showHand('#cpu-hand', cpu, round.result === 'cpu', round.result === 'you');

  $('#line').textContent = `${explain(you, cpu)} ${headline(round.result)}.`;

  showBoard();
  addToHistory(round);

  busy = false;
  setButtons(!match.winner);

  showResult(round);
}

function countIn() {
  for (const id of ['#you-hand', '#cpu-hand']) {
    setIcon(id, 'unknown', '');
  }

  if (reducedMotion) return Promise.resolve();

  const hands = [$('#you-hand'), $('#cpu-hand')];

  for (const hand of hands) {
    hand.classList.add('counting');
  }

  return new Promise((resolve) => {
    const done = () => {
      for (const hand of hands) {
        hand.classList.remove('counting');
      }
      resolve();
    };

    hands[0].addEventListener('animationend', done, { once: true });
    setTimeout(done, 1000);
  });
}

function showHand(id, move, won, lost) {
  setIcon(id, move, 'revealed');

  const hand = $(id);
  hand.classList.toggle('won', won);
  hand.classList.toggle('lost', lost);
}

function setIcon(id, move, extra) {
  const hand = $(id);

  hand.className = `hand ${move} ${extra}`;
  hand.querySelector('use').setAttribute('href', `#icon-${move}`);
}

function headline(result) {
  if (result === 'draw') return 'A draw';

  return result === 'you'
    ? 'You win the round'
    : 'The computer wins the round';
}

function showBoard() {
  $('#you-score').textContent = match.you;
  $('#cpu-score').textContent = match.cpu;

  $('#you-pips').replaceChildren(...pips(match.you));
  $('#cpu-pips').replaceChildren(...pips(match.cpu));

  $('#round-label').textContent = match.winner
    ? 'Match over'
    : `Round ${match.round + 1}`;

  $('#draws-label').textContent = match.draws === 1
    ? '1 draw'
    : `${match.draws} draws`;
}

function pips(wins) {
  return Array.from({ length: WINS_NEEDED }, (_, i) => {
    const pip = document.createElement('i');

    if (i < wins) pip.className = 'on';

    return pip;
  });
}

function addToHistory(round) {
  const item = document.createElement('li');

  const who = round.result === 'draw'
    ? 'draw'
    : round.result === 'you'
      ? 'you won'
      : 'computer won';

  item.innerHTML = `Round ${round.round}: ${round.you} vs ${round.cpu}, <b class="${round.result}"></b>`;

  item.querySelector('b').textContent = who;

  $('#history').prepend(item);
}

function showResult(round) {
  dialog.className = round.result;

  $('#result-kicker').textContent = match.winner
    ? 'Match over'
    : `Round ${round.round}`;

  let title = headline(round.result);

  if (match.winner === 'you') {
    title = `You win the match ${match.you}-${match.cpu}`;
  } else if (match.winner === 'cpu') {
    title = `The computer wins the match ${match.cpu}-${match.you}`;
  }

  $('#result-title').textContent = title;

  $('#result-you use').setAttribute('href', `#icon-${round.you}`);
  $('#result-cpu use').setAttribute('href', `#icon-${round.cpu}`);

  $('#result-text').textContent = explain(round.you, round.cpu);

  $('#result-close').textContent = match.winner
    ? 'Play again'
    : 'Next round';

  dialog.showModal();
}

dialog.addEventListener('close', () => {
  if (match.winner) {
    startMatch();
  } else {
    moveButtons[0].focus();
  }
});

function startMatch() {
  match = newMatch();

  for (const id of ['#you-hand', '#cpu-hand']) {
    setIcon(id, 'unknown', '');
  }

  $('#line').textContent =
    'Choose your move. You can also press R, P or S.';

  $('#history').replaceChildren();

  showBoard();
  setButtons(true);
}

function setButtons(on) {
  for (const button of moveButtons) {
    button.disabled = !on;
  }
}

for (const button of moveButtons) {
  button.addEventListener('click', () => {
    run(() => choose(button.dataset.move));
  });
}

document.addEventListener('keydown', (event) => {
  const move = {
    r: 'rock',
    p: 'paper',
    s: 'scissors'
  }[event.key.toLowerCase()];

  if (
    move &&
    !dialog.open &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  ) {
    run(() => choose(move));
  }
});

$('#new-match').addEventListener('click', () => run(startMatch));

function seededRandom(seed) {
  if (seed === null || seed === '') return Math.random;

  let a = Number(seed) >>> 0;

  return () => {
    a = (a + 0x6d2b79f5) >>> 0;

    let t = a;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function run(action) {
  try {
    await action();
  } catch (err) {
    busy = false;
    setButtons(!match.winner);

    const note = $('#todo-note');

    note.textContent = /^TODO \d+/.test(err.message)
      ? `${err.message} (in game.js). Write it, save, and reload the page. node check.mjs shows what it must do.`
      : `Something went wrong: ${err.message}. Press F12 and open the Console to see where.`;

    note.hidden = false;
  }
}

showBoard();