export const MOVES = ['rock', 'paper', 'scissors'];

export const BEATS = {
  rock: 'scissors',
  paper: 'rock',
  scissors: 'paper'
};

export const VERBS = {
  rock: 'crushes',
  paper: 'covers',
  scissors: 'cut'
};

export const WINS_NEEDED = 3;

export function newMatch() {
  return {
    round: 0,
    you: 0,
    cpu: 0,
    draws: 0,
    history: [],
    winner: null
  };
}

export function beaterOf(move) {
  return MOVES.find((m) => BEATS[m] === move);
}

export function cpuPick(random = Math.random) {
  const index = Math.floor(random() * MOVES.length);
  return MOVES[index];
}

export function roundWinner(you, cpu) {
  if (!MOVES.includes(you)) {
    throw new Error(`"${you}" is not a move`);
  }

  if (!MOVES.includes(cpu)) {
    throw new Error(`"${cpu}" is not a move`);
  }

  if (you === cpu) return 'draw';

  if (BEATS[you] === cpu) return 'you';

  return 'cpu';
}

export function explain(you, cpu) {
  const result = roundWinner(you, cpu);

  if (result === 'draw') {
    return `Both chose ${you}.`;
  }

  if (result === 'you') {
    return `${you.charAt(0).toUpperCase() + you.slice(1)} ${VERBS[you]} ${cpu}.`;
  }

  return `${cpu.charAt(0).toUpperCase() + cpu.slice(1)} ${VERBS[cpu]} ${you}.`;
}

export function playRound(match, you, cpu) {
  if (match.winner) {
    throw new Error('The match is over: start a new one.');
  }

  const result = roundWinner(you, cpu);

  const updatedMatch = {
    ...match,
    round: match.round + 1,
    you: match.you + (result === 'you' ? 1 : 0),
    cpu: match.cpu + (result === 'cpu' ? 1 : 0),
    draws: match.draws + (result === 'draw' ? 1 : 0),
    history: [
      ...match.history,
      {
        round: match.round + 1,
        you,
        cpu,
        result
      }
    ]
  };

  if (updatedMatch.you >= WINS_NEEDED) {
    updatedMatch.winner = 'you';
  } else if (updatedMatch.cpu >= WINS_NEEDED) {
    updatedMatch.winner = 'cpu';
  }

  return updatedMatch;
}

export function smartPick(history, random = Math.random) {
  if (history.length === 0) {
    return cpuPick(random);
  }

  const counts = {
    rock: 0,
    paper: 0,
    scissors: 0
  };

  history.forEach((entry) => {
    counts[entry.you]++;
  });

  const highest = Math.max(...Object.values(counts));

  const tied = MOVES.filter((move) => counts[move] === highest);

  const favourite = tied[Math.floor(random() * tied.length)];

  return beaterOf(favourite);
}