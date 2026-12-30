// check.mjs: checks your code the way a reviewer would.
//
// Run it in this folder:
//
//     node check.mjs
//
// Each line says PASS or FAIL, and a FAIL line says what came back instead. It loads your files fresh
// every time, so just run it again after a change. The checks call your functions with values of their
// own and never touch the page, so they run without a browser. You do not need to change this file.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspect, isDeepStrictEqual } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const SECONDS = 5;                                // the most time one check may take
const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- what the checks use
const CHECKS = [];

function check(name, fn) {
  CHECKS.push({ name, fn });
}

class Failed extends Error {}

function fail(message) {
  throw new Failed(message);
}

function show(value) {
  const text = inspect(value, { depth: 5, breakLength: Infinity, maxArrayLength: 40, maxStringLength: 200 });
  return text.length > 400 ? `${text.slice(0, 400)} (and more)` : text;
}

// expect(actual, wanted): the same value, compared all the way down (arrays and objects too).
function expect(actual, wanted, what = '') {
  if (!isDeepStrictEqual(actual, wanted)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${show(wanted)}`);
  }
}

// ok(test, message): fail with the message when the test is false.
function ok(test, message) {
  if (!test) fail(message);
}

// near(actual, wanted): numbers equal to within a small tolerance (for sums of decimals).
function near(actual, wanted, what = '', tolerance = 1e-6) {
  if (typeof actual !== 'number' || !(Math.abs(actual - wanted) <= tolerance)) {
    fail(`${what ? `${what}: ` : ''}got ${show(actual)}, expected ${wanted}`);
  }
}

// throws(fn, what): the call must throw an Error; gives back its message.
function throws(fn, what) {
  try {
    fn();
  } catch (err) {
    if (err instanceof Failed || isTodo(err)) throw err;
    return String(err && err.message);
  }
  return fail(`${what}: expected an error, but it gave an answer instead`);
}

// randomFrom(0.5, 0.1): a stand-in for Math.random that gives these numbers in turn, then again.
function randomFrom(...values) {
  let i = 0;
  const random = () => {
    random.calls += 1;
    const v = values[i % values.length];
    i += 1;
    return v;
  };
  random.calls = 0;
  return random;
}

// fakeStorage(): a stand-in for localStorage. Like the real one, it keeps every value as text.
function fakeStorage(start = {}) {
  const data = new Map(Object.entries(start).map(([k, v]) => [k, String(v)]));
  return {
    data,
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => (data.has(String(k)) ? data.get(String(k)) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
    clear: () => { data.clear(); },
  };
}

// load('./game.js'): your module, loaded fresh, or a message that says why it would not load.
async function load(file) {
  try {
    return await import(`${pathToFileURL(path.join(HERE, file)).href}?fresh=${Date.now()}`);
  } catch (err) {
    parentPort.postMessage({ type: 'fatal', text: `${file} could not be loaded, so no check ran.\n${describe(err)}` });
    setInterval(() => {}, 60000);              // wait here until the supervisor stops this thread
    return new Promise(() => {});
  }
}

function isTodo(err) {
  return err instanceof Error && /^TODO \d+/.test(err.message);
}

// Where an error happened in your files: "game.js line 42".
function whereIn(err) {
  for (const line of String(err && err.stack).split('\n')) {
    const m = line.match(/file:\/\/\/?(.+?):(\d+):\d+\)?$/);
    if (!m) continue;
    const name = path.basename(decodeURIComponent(m[1]).replace(/\?fresh=\d+$/, ''));
    if (name !== 'check.mjs') return `${name} line ${m[2]}`;
  }
  return '';
}

function describe(err) {
  if (err instanceof Failed) return err.message;
  if (isTodo(err)) return `not written yet: ${err.message}`;
  if (!(err instanceof Error)) return `your code threw ${show(err)}, not an Error`;
  const where = whereIn(err);
  let text = `${err.name}: ${err.message}${where ? ` (${where})` : ''}`;
  if (err.name === 'ReferenceError' && /\b(document|window|localStorage|requestAnimationFrame)\b/.test(err.message)) {
    text += '\nThe checks run without a page: keep code that uses the page in main.js';
  } else if (err.name === 'SyntaxError' && !where) {
    const at = String(err.stack).split('\n')[0];
    if (at.includes('file:')) text += `\nat ${at.replace(/^file:\/\/\/?/, '')}`;
  }
  return text;
}

// ---------------------------------------------------------------- the supervisor (the first thread)
// The checks run in a second thread, so a loop that never ends can be stopped after SECONDS and the
// checks after it still run.
function runFrom(from) {
  return new Promise((resolve) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { from }, stdout: true, stderr: true });
    let total = 0;
    let passed = 0;
    let current = null;
    let logs = [];
    let timer = null;
    let settled = false;
    const finish = (stoppedAt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      resolve({ total, passed, stoppedAt });
    };
    const report = (good, name, detail) => {
      console.log(`  ${good ? 'PASS' : 'FAIL'}  ${name}`);
      if (detail) for (const line of detail.split('\n')) console.log(`        ${line}`);
      for (const line of logs.slice(0, 5)) console.log(`        console.log in your code: ${line}`);
      if (logs.length > 5) console.log(`        (and ${logs.length - 5} more console.log lines)`);
      logs = [];
    };
    worker.stdout.on('data', (d) => process.stdout.write(d));
    worker.stderr.on('data', (d) => process.stdout.write(d));
    worker.on('message', (m) => {
      if (m.type === 'total') total = m.n;
      if (m.type === 'log') logs.push(m.text);
      if (m.type === 'fatal') {
        console.log(m.text);
        finish(null);
      }
      if (m.type === 'start') {
        current = m;
        clearTimeout(timer);
        timer = setTimeout(() => {
          report(false, m.name, `still running after ${SECONDS} seconds: look for a loop that never ends`);
          finish(m.i);
        }, SECONDS * 1000);
      }
      if (m.type === 'result') {
        clearTimeout(timer);
        current = null;
        if (m.ok) passed += 1;
        report(m.ok, m.name, m.detail);
      }
    });
    worker.on('error', (err) => {
      if (settled) return;
      if (current) {
        report(false, current.name, describe(err));
        finish(current.i);
      } else {
        console.log(describe(err));
        finish(null);
      }
    });
    worker.on('exit', () => {
      if (current && !settled) {
        report(false, current.name, 'it waited for something that never happened (a Promise that never settles?)');
        finish(current.i);
      } else {
        finish(null);
      }
    });
  });
}

if (isMainThread) {
  console.log('Checking your code\n');
  let from = 0;
  let total = 0;
  let passed = 0;
  for (;;) {
    const r = await runFrom(from);
    total = Math.max(total, r.total);
    passed += r.passed;
    if (r.stoppedAt === null) break;
    from = r.stoppedAt + 1;
  }
  if (total > 0) console.log(`\n${passed} of ${total} checks passed.`);
  process.exit(total > 0 && passed === total ? 0 : 1);
}

// ---------------------------------------------------------------- the checks (the second thread)
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => parentPort.postMessage({
    type: 'log', text: args.map((a) => (typeof a === 'string' ? a : show(a))).join(' ').slice(0, 300),
  });
}

const game = await load('./game.js');
const { MOVES } = game;

// ---------------------------------------------------------------- written for you
check('BEATS: rock beats scissors, paper beats rock, scissors beat paper; beaterOf finds the winner', () => {
  expect(game.BEATS, { rock: 'scissors', paper: 'rock', scissors: 'paper' });
  expect(MOVES.map(game.beaterOf), ['paper', 'scissors', 'rock'], 'beaterOf rock, paper and scissors');
});

check('newMatch starts at round 0 with no score, no history and no winner', () => {
  expect(game.newMatch(), { round: 0, you: 0, cpu: 0, draws: 0, history: [], winner: null });
});

// ---------------------------------------------------------------- TODO 1
check('cpuPick turns random() into a move: 0 is rock, 0.34 is paper, 0.99 is scissors', () => {
  expect(game.cpuPick(randomFrom(0)), 'rock', 'random() gave 0');
  expect(game.cpuPick(randomFrom(0.34)), 'paper', 'random() gave 0.34');
  expect(game.cpuPick(randomFrom(0.99)), 'scissors', 'random() gave 0.99');
});

check('cpuPick calls random() exactly once', () => {
  const random = randomFrom(0.5);
  game.cpuPick(random);
  expect(random.calls, 1, 'calls to random()');
});

check('cpuPick with Math.random gives each move about a third of the time', () => {
  const counts = { rock: 0, paper: 0, scissors: 0 };
  for (let i = 0; i < 6000; i += 1) {
    const move = game.cpuPick();
    ok(MOVES.includes(move), `cpuPick() gave ${JSON.stringify(move)}`);
    counts[move] += 1;
  }
  for (const move of MOVES) {
    ok(counts[move] > 1700 && counts[move] < 2300, `${move} came up ${counts[move]} times in 6000, expected about 2000`);
  }
});

// ---------------------------------------------------------------- TODO 2
check('roundWinner: each move beats one other and loses to the third', () => {
  expect(game.roundWinner('rock', 'scissors'), 'you', 'rock vs scissors');
  expect(game.roundWinner('paper', 'rock'), 'you', 'paper vs rock');
  expect(game.roundWinner('scissors', 'paper'), 'you', 'scissors vs paper');
  expect(game.roundWinner('scissors', 'rock'), 'cpu', 'scissors vs rock');
  expect(game.roundWinner('rock', 'paper'), 'cpu', 'rock vs paper');
  expect(game.roundWinner('paper', 'scissors'), 'cpu', 'paper vs scissors');
});

check('roundWinner: the same move is a draw', () => {
  for (const move of MOVES) expect(game.roundWinner(move, move), 'draw', `${move} vs ${move}`);
});

check('roundWinner throws an Error for a move that is not in MOVES', () => {
  const message = throws(() => game.roundWinner('lizard', 'rock'), 'roundWinner(lizard, rock)');
  expect(message, '"lizard" is not a move', 'the error message');
  throws(() => game.roundWinner('rock', 'Rock'), 'roundWinner(rock, Rock): capitals are not a move');
});

// ---------------------------------------------------------------- TODO 3
check('explain puts the winning move first, whoever played it', () => {
  expect(game.explain('paper', 'rock'), 'Paper covers rock.');
  expect(game.explain('rock', 'paper'), 'Paper covers rock.');
  expect(game.explain('rock', 'scissors'), 'Rock crushes scissors.');
  expect(game.explain('paper', 'scissors'), 'Scissors cut paper.');
});

check('explain says "Both chose rock." for a draw', () => {
  for (const move of MOVES) expect(game.explain(move, move), `Both chose ${move}.`);
});

// ---------------------------------------------------------------- TODO 4
check('playRound counts a win, a loss and a draw, and moves on a round each time', () => {
  let match = game.newMatch();
  match = game.playRound(match, 'rock', 'scissors');
  match = game.playRound(match, 'rock', 'paper');
  match = game.playRound(match, 'paper', 'paper');
  expect([match.round, match.you, match.cpu, match.draws], [3, 1, 1, 1], '[round, you, cpu, draws]');
  expect(match.winner, null, 'winner after 3 rounds');
});

check('playRound adds { round, you, cpu, result } to the end of history', () => {
  let match = game.playRound(game.newMatch(), 'paper', 'rock');
  match = game.playRound(match, 'scissors', 'scissors');
  expect(match.history, [
    { round: 1, you: 'paper', cpu: 'rock', result: 'you' },
    { round: 2, you: 'scissors', cpu: 'scissors', result: 'draw' },
  ]);
});

check('playRound gives back a new match and leaves the old one, and its history, as they were', () => {
  const before = game.newMatch();
  const after = game.playRound(before, 'rock', 'scissors');
  expect(before, game.newMatch(), 'the match passed in, afterwards');
  ok(after !== before, 'playRound gave back the same object it was given: make a new one');
  ok(after.history !== before.history, 'the new match shares its history list with the old one: copy it');
});

check('playRound sets the winner at 3 round wins, and then refuses another round', () => {
  let match = game.newMatch();
  for (const [you, cpu] of [['rock', 'paper'], ['rock', 'scissors'], ['paper', 'scissors'], ['paper', 'rock'],
    ['scissors', 'paper']]) {
    match = game.playRound(match, you, cpu);
  }
  expect([match.you, match.cpu, match.winner], [3, 2, 'you'], '[you, cpu, winner] after 3-2');
  const message = throws(() => game.playRound(match, 'rock', 'rock'), 'a round after the match is over');
  expect(message, 'The match is over: start a new one.', 'the error message');
  let lost = game.newMatch();
  for (let i = 0; i < 3; i += 1) lost = game.playRound(lost, 'rock', 'paper');
  expect(lost.winner, 'cpu', 'winner after the computer wins 3 rounds');
});

// ---------------------------------------------------------------- TODO 5
const played = (...moves) => moves.map((you, i) => ({ round: i + 1, you, cpu: 'rock', result: 'draw' }));

check('smartPick with no history yet plays cpuPick(random)', () => {
  expect(game.smartPick([], randomFrom(0.99)), 'scissors', 'random() gave 0.99');
  expect(game.smartPick([], randomFrom(0)), 'rock', 'random() gave 0');
});

check('smartPick beats the move you played most: rock twice and paper once gets paper', () => {
  expect(game.smartPick(played('rock', 'paper', 'rock'), randomFrom(0.5)), 'paper');
  expect(game.smartPick(played('scissors', 'scissors', 'paper', 'scissors'), randomFrom(0.5)), 'rock');
});

check('smartPick breaks a tie with random(), taking the tied moves in MOVES order', () => {
  const tie = played('scissors', 'rock');             // rock and scissors once each: tied is [rock, scissors]
  expect(game.smartPick(tie, randomFrom(0)), 'paper', 'random() gave 0: beat rock');
  expect(game.smartPick(tie, randomFrom(0.99)), 'rock', 'random() gave 0.99: beat scissors');
});

check('smartPick does not change the history it is given', () => {
  const history = played('rock', 'paper');
  const copy = JSON.parse(JSON.stringify(history));
  game.smartPick(history, randomFrom(0.5));
  expect(history, copy, 'history afterwards');
});

parentPort.postMessage({ type: 'total', n: CHECKS.length });
for (let i = workerData.from; i < CHECKS.length; i += 1) {
  const { name, fn } = CHECKS[i];
  parentPort.postMessage({ type: 'start', i, name });
  let detail = null;
  try {
    await fn();
  } catch (err) {
    detail = describe(err);
  }
  parentPort.postMessage({ type: 'result', i, name, ok: detail === null, detail });
}
