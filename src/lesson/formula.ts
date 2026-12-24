/*
 * Formulas are written once, as in `T = F * r`, and shown three ways: in words, in symbols, with numbers.
 * The proof also computes them, so that no picture shows a sum that is wrong.
 */
import type { Numbers, Symbols } from './lesson.ts';

export type Node =
  | { is: 'number'; text: string }
  | { is: 'symbol'; key: string }
  | { is: 'word'; text: string }
  | { is: 'minus'; of: Node }
  | { is: 'chain'; ops: string[]; of: Node[] } // a + b - c, a * b, a = b = c
  | { is: 'over'; top: Node; bottom: Node }
  | { is: 'power'; base: Node; to: Node }
  | { is: 'call'; name: string; of: Node[] }
  | { is: 'brackets'; of: Node }
  | { is: 'matrix'; rows: Node[][] };

const FUNCTIONS: Record<string, ((...x: number[]) => number) | undefined> = {
  sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, atan2: Math.atan2, asin: Math.asin, acos: Math.acos,
  // A hair more, so that 3 * 0.1 / 0.1 is three whole steps and not two.
  floor: (x) => Math.floor(x + 1e-6),
  exp: Math.exp, ln: Math.log, log: Math.log10, min: Math.min, max: Math.max, abs: Math.abs, sum: undefined, change: undefined,
};
export const RELATIONS: Readonly<Record<string, string>> = { '=': '=', '<': '<', '>': '>', '<=': '≤', '>=': '≥', '~': '≈', '->': '→' };
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([\p{L}][\p{L}\p{N}_]*)|"([^"]*)"|(<=|>=|->|[=<>~+\-*/^(),;[\]]))/uy;

interface Token { number?: string; name?: string; word?: string; sign?: string }

function tokens(source: string): Token[] {
  const found: Token[] = [];
  TOKEN.lastIndex = 0;
  const end = source.trimEnd().length;
  while (TOKEN.lastIndex < end) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(source);
    if (!m) throw new Error(`formula "${source}": cannot read "${source.slice(at).trim()}"`);
    found.push({ number: m[1], name: m[2], word: m[3], sign: m[4] });
  }
  return found;
}

/**
 * Reads `x + K * (z - x)`. Names are symbols of the lesson; `pi` and the functions sqrt, sin, cos, tan, atan, atan2, asin, acos,
 * exp, ln, log, min, max, abs, floor ("whole steps in"), sum, change (Δ) are known. `"text"` is shown as it is, `[a, b; c, d]` is a matrix.
 * Two things next to each other, as in `2 pi f`, are multiplied without a sign; next to a `"text"` they are just read on.
 */
export function parse(source: string, symbols: Symbols): Node {
  const all = tokens(source);
  let i = 0;
  const fail = (what: string): never => { throw new Error(`formula "${source}": ${what}`); };
  const sign = () => all[i]?.sign;
  const take = (want: string) => (sign() === want ? (i++, true) : false);
  const need = (want: string) => { if (!take(want)) fail(`"${want}" is missing`); };

  const chain = (ops: (sign: string | undefined) => string | undefined, next: () => Node): Node => {
    const of = [next()], used: string[] = [];
    for (let op = ops(sign()); op !== undefined; op = ops(sign())) {
      if (op !== '') i++;
      used.push(op);
      of.push(next());
    }
    return of.length === 1 ? of[0] : { is: 'chain', ops: used, of };
  };
  const bare = (x: Node) => (x.is === 'brackets' ? x.of : x);
  const relation = (): Node => chain((s) => (s !== undefined && s in RELATIONS ? s : undefined), plus);
  const plus = (): Node => chain((s) => (s === '+' || s === '-' ? s : undefined), times);
  const starts = () => i < all.length && (all[i].sign === undefined || all[i].sign === '(' || all[i].sign === '[');
  const times = (): Node => chain((s) => (s === '*' ? '*' : starts() ? '' : undefined), over);
  /** A fraction takes only its neighbours: `1 / 2 * m` is half of m. Brackets around a part are not shown. */
  const over = (): Node => {
    let node = power();
    while (take('/')) node = { is: 'over', top: bare(node), bottom: bare(power()) };
    return node;
  };
  const power = (): Node => {
    if (take('-')) return { is: 'minus', of: power() };
    const base = atom();
    return take('^') ? { is: 'power', base, to: power() } : base;
  };
  const atom = (): Node => {
    const token = all[i++] ?? fail('it ends too early');
    if (token.number !== undefined) return { is: 'number', text: token.number };
    if (token.word !== undefined) return { is: 'word', text: token.word };
    if (token.name !== undefined) {
      if (token.name in symbols) return { is: 'symbol', key: token.name };
      if (token.name === 'pi') return { is: 'number', text: 'π' };
      if (!(token.name in FUNCTIONS)) fail(`"${token.name}" is not explained in \`symbols\``);
      need('(');
      const of = [relation()];
      while (take(',')) of.push(relation());
      need(')');
      return { is: 'call', name: token.name, of };
    }
    if (token.sign === '(') {
      const of = relation();
      need(')');
      return { is: 'brackets', of };
    }
    if (token.sign === '[') {
      const rows: Node[][] = [[relation()]];
      while (!take(']')) {
        if (take(',')) rows[rows.length - 1].push(relation());
        else {
          need(';');
          rows.push([relation()]);
        }
      }
      return { is: 'matrix', rows };
    }
    return fail(`"${token.sign}" is in a strange place`);
  };
  const node = relation();
  if (i < all.length) fail(`cannot read on at "${all[i].sign ?? all[i].name ?? all[i].number}"`);
  return node;
}

/** The names of the symbols that a formula uses. */
export function symbolsIn(node: Node, found = new Set<string>()): Set<string> {
  switch (node.is) {
    case 'symbol': found.add(node.key); break;
    case 'minus': case 'brackets': symbolsIn(node.of, found); break;
    case 'chain': case 'call': for (const part of node.of) symbolsIn(part, found); break;
    case 'over': symbolsIn(node.top, found); symbolsIn(node.bottom, found); break;
    case 'power': symbolsIn(node.base, found); symbolsIn(node.to, found); break;
    case 'matrix': for (const row of node.rows) for (const part of row) symbolsIn(part, found); break;
  }
  return found;
}

/** Higher than one line, so that brackets and roots around it must grow. */
export function isTall(node: Node): boolean {
  switch (node.is) {
    case 'over': case 'matrix': return true;
    case 'minus': case 'brackets': return isTall(node.of);
    case 'chain': case 'call': return node.of.some(isTall);
    case 'power': return isTall(node.base);
    default: return false;
  }
}

/** The value, or undefined when it has none: words, sums, matrices. */
export function compute(node: Node, n: Numbers): number | undefined {
  const all = (nodes: Node[]) => {
    const values = nodes.map((x) => compute(x, n));
    return values.includes(undefined) ? undefined : (values as number[]);
  };
  switch (node.is) {
    case 'number': return node.text === 'π' ? Math.PI : Number(node.text);
    case 'symbol': return n[node.key];
    case 'word': case 'matrix': return undefined;
    case 'brackets': return compute(node.of, n);
    case 'minus': {
      const x = compute(node.of, n);
      return x === undefined ? undefined : -x;
    }
    case 'chain': {
      const x = all(node.of);
      if (!x || node.ops[0] in RELATIONS) return undefined;
      return x.reduce((sum, value, k) => (node.ops[k - 1] === '+' ? sum + value : node.ops[k - 1] === '-' ? sum - value : sum * value));
    }
    case 'over': {
      const x = all([node.top, node.bottom]);
      return x && x[0] / x[1];
    }
    case 'power': {
      const x = all([node.base, node.to]);
      return x && x[0] ** x[1];
    }
    case 'call': {
      const x = all(node.of);
      return x && FUNCTIONS[node.name]?.(...x);
    }
  }
}

/** What is wrong with the numbers in a formula, or undefined. `~` and `->` promise nothing, so they are not checked. */
export function wrongIn(node: Node, n: Numbers): string | undefined {
  for (const key of symbolsIn(node)) if (!Number.isFinite(n[key])) return `the number of "${key}" is ${n[key]}`;
  if (node.is !== 'chain' || !(node.ops[0] in RELATIONS)) return undefined;
  const values = node.of.map((x) => compute(x, n));
  for (const [k, op] of node.ops.entries()) {
    const a = values[k], b = values[k + 1];
    if (a === undefined || b === undefined) continue;
    const near = 0.02 * Math.max(Math.abs(a), Math.abs(b)) + 1e-6;
    if (op === '=' ? Math.abs(a - b) > near : op[0] === '<' ? a > b + near : op[0] === '>' ? a < b - near : false) return `${+a.toPrecision(4)} ${RELATIONS[op]} ${+b.toPrecision(4)} is not true`;
  }
  return undefined;
}
