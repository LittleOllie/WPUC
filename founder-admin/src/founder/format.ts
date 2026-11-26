export function formatFounderNumber(value: number) {
  return `#${String(value).padStart(3, '0')}`;
}

export function chapterLine(chapterNumber: number, title: string) {
  const name = chapterNumber === 1 ? 'THE FIRST 101' : title;
  return `CHAPTER ${String(chapterNumber).padStart(2, '0')} — ${name}`;
}

export function formatLongDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function remainingCopy(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  const day = 24 * 60 * 60 * 1000;
  if (ms < day) return 'Less than a day remaining';
  const days = Math.ceil(ms / day);
  if (days === 1) return '1 day remaining';
  return `${days} days remaining`;
}

export function planNumbers(start: number, end: number, taken: Iterable<number>, count: number) {
  const used = new Set(taken);
  const planned: number[] = [];
  for (let number = start; number <= end && planned.length < count; number += 1) {
    if (used.has(number)) continue;
    used.add(number);
    planned.push(number);
  }
  return planned;
}

export function formatNumberSpan(numbers: number[]) {
  if (numbers.length === 0) return '';
  const sorted = [...numbers].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0]!;
  let previous = start;
  const one = (value: number) => formatFounderNumber(value);
  const flush = (end: number) => {
    parts.push(start === end ? one(start) : `${one(start)}–${one(end)}`);
  };
  for (const value of sorted.slice(1)) {
    if (value === previous + 1) {
      previous = value;
      continue;
    }
    flush(previous);
    start = value;
    previous = value;
  }
  flush(previous);
  return parts.join(', ');
}
