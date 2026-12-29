// A small model that picks one answer out of several, such as the total out of all the amounts on a bill.
// Each candidate comes with clues ("the word total stands beside it", "it is the largest"). The model holds one number
// per clue: how much that clue speaks for or against. The sum is a candidate's score, and softmax turns the scores
// into chances that add up to 1. This is multinomial logistic regression, small enough to train inside the browser.

export type Choice = { value: number; clues: string[] };
/** One bill to learn from: its candidates, and which of them was right. */
export type Example = { choices: string[][]; right: number };
export type Weights = Record<string, number>;

export const scoreOf = (clues: string[], w: Weights) => clues.reduce((a, c) => a + (w[c] ?? 0), 0);

/** The chance of each candidate. */
export function chances(choices: string[][], w: Weights): number[] {
  const scores = choices.map((c) => scoreOf(c, w));
  const top = Math.max(...scores);
  const powers = scores.map((s) => Math.exp(s - top));
  const sum = powers.reduce((a, b) => a + b, 0);
  return powers.map((p) => p / sum);
}

export const pickOf = (choices: string[][], w: Weights) => chances(choices, w).reduce((best, p, i, all) => (p > all[best] ? i : best), 0);

/** How many bills the weights get right. */
export const examOf = (examples: Example[], w: Weights) => examples.filter((e) => pickOf(e.choices, w) === e.right).length;

/**
 * Go through the bills several times. After each one, move the clues of the right answer up and those of the wrong ones
 * down, by as much as the model was off (gradient descent). `hold` pulls every number back to where it began, so a
 * handful of bills can tune the model but never turn it upside down.
 */
export function learn(examples: Example[], start: Weights, { rounds = 30, rate = 0.1, hold = 0.01, seed = 1 } = {}): Weights {
  const w = { ...start };
  const order = examples.map((_, i) => i);
  let s = seed;
  for (let r = 0; r < rounds; r++) {
    for (let i = order.length - 1; i > 0; i--) { // a new order each time, the same on every device
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const step = rate / (1 + r * 0.1);
    for (const at of order) {
      const { choices, right } = examples[at];
      chances(choices, w).forEach((p, i) => {
        const off = (i === right ? 1 : 0) - p;
        if (Math.abs(off) > 1e-4) for (const c of choices[i]) w[c] = (w[c] ?? 0) + step * off;
      });
      for (const c of new Set(choices.flat())) w[c] = (w[c] ?? 0) - step * hold * ((w[c] ?? 0) - (start[c] ?? 0));
    }
  }
  return w;
}
