export type TimelineValue = { kind: 'exact' | 'relative' | 'period' | 'unset'; value: string; calendar?: string; endValue?: string; endKind?: 'exact' | 'relative' | 'period' | 'unset'; duration?: string };
export type TimelinePlacement = { id: string; start: number; end: number; x: number; width: number; lane: number };

const DAY = 86_400_000;

function exactCoordinate(value: string): number | undefined {
  const text = value.trim();
  if (/^\d{4}$/.test(text)) return Date.UTC(Number(text), 0, 1) / DAY;
  if (/^\d{4}-\d{2}$/.test(text)) {
    const [year, month] = text.split('-').map(Number);
    if (month < 1 || month > 12) return undefined;
    return Date.UTC(year, month - 1, 1) / DAY;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const time = Date.parse(`${text}T00:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== text) return undefined;
  return time / DAY;
}

function relativeCoordinate(value: string): number | undefined {
  const text = value.trim().toLowerCase();
  const match = text.match(/^(?:day|giorno|giorni|ziua|zile)\s*(-?\d+(?:\.\d+)?)$|^(-?\d+(?:\.\d+)?)\s*(?:d|day|days|zi|zile)$|^(?:week|weeks|settimana|settimane|săptămâna|săptămâni)\s*(-?\d+(?:\.\d+)?)$|^(-?\d+(?:\.\d+)?)\s*(?:w|week|weeks|săpt\.?|săptămâni)$|^(?:month|months|mese|mesi|lună|luni)\s*(-?\d+(?:\.\d+)?)$|^(-?\d+(?:\.\d+)?)\s*(?:mo|month|months|luni)$|^(?:year|years|anno|anni|an|ani)\s*(-?\d+(?:\.\d+)?)$|^(-?\d+(?:\.\d+)?)\s*(?:y|year|years|an|ani)$/);
  if (!match) return undefined;
  const n = Number(match.slice(1).find((part) => part !== undefined));
  if (!Number.isFinite(n)) return undefined;
  if (/week|săpt|settim|\bw\b/.test(text)) return n * 7;
  if (/month|mese|luni|lună|\bmo\b/.test(text)) return n * 30;
  if (/year|anno|anni|\ban\b|\bani\b|\by\b/.test(text)) return n * 365;
  return n;
}

function coordinate(kind: TimelineValue['kind'] | undefined, value: string): number | undefined {
  if (kind === 'exact') return exactCoordinate(value);
  if (kind === 'relative') return relativeCoordinate(value);
  if (kind === 'period') {
    const match = value.trim().match(/^(\d{1,6})(?:\s*[-–—]\s*(\d{1,6}))?$/);
    return match ? Date.UTC(Number(match[1]), 0, 1) / DAY : undefined;
  }
  return undefined;
}

function periodEnd(value: string): number | undefined {
  const match = value.trim().match(/^\d{1,6}\s*[-–—]\s*(\d{1,6})$/);
  return match ? Date.UTC(Number(match[1]), 0, 1) / DAY : undefined;
}

function durationDays(value: string): number | undefined {
  const match = value.trim().toLowerCase().match(/^(\d+(?:\.\d+)?)\s*(d|day|days|zi|zile|w|week|weeks|săpt\.?|săptămâni|mo|month|months|luni|y|year|years|ani)?$/);
  if (!match) return undefined;
  const amount = Number(match[1]);
  const unit = match[2] || 'd';
  if (/^(w|week|săpt)/.test(unit)) return amount * 7;
  if (/^(mo|month|luni)/.test(unit)) return amount * 30;
  if (/^(y|year|ani)/.test(unit)) return amount * 365;
  return amount;
}

export function placeTimelineEvents(events: Array<{ id: string; date: TimelineValue }>, zoom: number): TimelinePlacement[] {
  const parsed = events.flatMap((event) => {
    const start = coordinate(event.date.kind, event.date.value);
    if (start === undefined) return [];
    const explicitEnd = event.date.endValue && (event.date.endKind || event.date.kind) === event.date.kind ? coordinate(event.date.endKind || event.date.kind, event.date.endValue) : undefined;
    const end = explicitEnd ?? (event.date.kind === 'period' ? periodEnd(event.date.value) : undefined);
    const duration = durationDays(event.date.duration || '');
    return [{ id: event.id, start, end: end !== undefined && end >= start ? end : start + (duration || 0) }];
  }).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  if (!parsed.length) return [];
  const origin = parsed[0].start;
  const pxPerDay = 1.5 * Math.max(1, Math.min(3, zoom));
  const laneEnds: number[] = [];
  return parsed.map((item) => {
    const x = (item.start - origin) * pxPerDay;
    const available = laneEnds.findIndex((end) => end <= x);
    const lane = available < 0 ? laneEnds.length : available;
    laneEnds[lane] = x + 230;
    return { id: item.id, start: item.start, end: item.end, x, width: Math.max(0, (item.end - item.start) * pxPerDay), lane };
  });
}

export function timelineGroupKey(value: TimelineValue): string | undefined {
  if (coordinate(value.kind, value.value) === undefined) return undefined;
  return `${value.kind}:${(value.calendar || '').trim() || 'default'}`;
}
