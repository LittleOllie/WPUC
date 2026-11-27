interface ChapterCardLike {
  chapterNumber: number;
  title: string;
  status: string;
  capacity: number;
  confirmed?: number;
  verified: number;
  available: number;
  config?: { entryMethodLabel: string; applicationStatusLabel: string } | null;
  allocationStatusLabel?: string;
}

const TILE_COLORS = ['#ffe566', '#dccbf8', '#f7cde1', '#b9dff4', '#c9e8cd', '#ffdccb'];

export function chapterTileColor(n: number) {
  return TILE_COLORS[(n - 1) % TILE_COLORS.length];
}

export function chapterDisplayTitle(card: ChapterCardLike) {
  if (card.chapterNumber === 1) return 'The First 101';
  const trimmed = card.title.trim();
  const dup = new RegExp(`^chapter\\s*0?${card.chapterNumber}\\b`, 'i').test(trimmed);
  return dup ? trimmed.replace(/^chapter\s*0?\d+\s*[—–-]?\s*/i, '').trim() || card.title : card.title;
}

export function allocationDisplayLabel(card: ChapterCardLike) {
  const held = card.confirmed ?? card.verified;
  if (card.status === 'draft' && held > 0) return 'In curation';
  if (card.status === 'locked') return 'Upcoming';
  if (card.status === 'complete') return 'Complete';
  if (card.status === 'collecting' || card.status === 'check-in') return 'In progress';
  if (card.status === 'draft') return 'In curation';
  return card.allocationStatusLabel ?? card.status;
}

export function applicationDisplayLabel(card: ChapterCardLike) {
  return card.config?.applicationStatusLabel ?? 'Not configured';
}

export function chapterInProgress(card: ChapterCardLike) {
  const held = card.confirmed ?? card.verified;
  return card.status !== 'locked' && card.status !== 'complete' && held < card.capacity;
}

export { TILE_COLORS };