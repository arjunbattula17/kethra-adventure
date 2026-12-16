/**
 * Numbers and lines the arcade draws every frame, made once and kept (DECISIONS D-55: nothing
 * allocated per frame). A line that changes rarely is made again only when what it shows changes.
 */
const ints = new Map<number, string>();
const groupedInts = new Map<number, string>();

/** `n` as digits. */
export function int(n: number): string {
  let s = ints.get(n);
  if (s === undefined) {
    s = String(n);
    if (ints.size < 4096) ints.set(n, s);
  }
  return s;
}

/** `n` with thousands grouped: 6,840. */
export function grouped(n: number): string {
  let s = groupedInts.get(n);
  if (s === undefined) {
    s = n.toLocaleString('en-US');
    if (groupedInts.size < 4096) groupedInts.set(n, s);
  }
  return s;
}

/** A line made from one value, remade only when the value changes. */
export function memo<T>(make: (v: T) => string): (v: T) => string {
  let last: T | undefined;
  let line = '';
  let made = false;
  return (v: T) => {
    if (!made || v !== last) {
      last = v;
      line = make(v);
      made = true;
    }
    return line;
  };
}

/** Zero to three stars out of three. */
export const STARS = ['☆☆☆', '★☆☆', '★★☆', '★★★'];
/** "1." to "5." for the score tables. */
export const RANKS = ['1.', '2.', '3.', '4.', '5.'];
