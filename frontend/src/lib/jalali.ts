// Zero-dependency Persian (Jalali / Solar Hijri) date formatter using Intl API

const faFullFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
});

const faShortFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const faMonthYearFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
});

const faDayFormatter = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "numeric",
});

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatJalaliFull(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return faFullFormatter.format(d);
}

export function formatJalaliShort(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return faShortFormatter.format(d);
}

export function formatJalaliMonthYear(d: Date): string {
  return faMonthYearFormatter.format(d);
}

export function formatJalaliDayNum(d: Date): string {
  return faDayFormatter.format(d);
}

export interface JalaliGridDay {
  date: Date;
  iso: string;
  dayLabel: string;
  isToday: boolean;
  isCurrentMonth: boolean;
}

/**
 * Generates a full Persian month calendar grid (Saturday -> Friday) containing the given anchor date.
 */
export function buildPersianMonthGrid(anchor: Date): {
  title: string;
  days: JalaliGridDay[];
  startOffset: number;
} {
  const todayISO = toISODate(new Date());
  const targetMonthYear = faMonthYearFormatter.format(anchor);

  // Walk back to first day of the current Persian month
  const cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate(), 12, 0, 0);
  while (faMonthYearFormatter.format(cursor) === targetMonthYear) {
    cursor.setDate(cursor.getDate() - 1);
  }
  cursor.setDate(cursor.getDate() + 1); // first day of Persian month

  // JS getDay(): 0=Sun..6=Sat -> Persian week index: 0=Sat, 1=Sun, 2=Mon, 3=Tue, 4=Wed, 5=Thu, 6=Fri
  const startOffset = (cursor.getDay() + 1) % 7;

  const days: JalaliGridDay[] = [];
  while (faMonthYearFormatter.format(cursor) === targetMonthYear) {
    const d = new Date(cursor);
    const iso = toISODate(d);
    days.push({
      date: d,
      iso,
      dayLabel: formatJalaliDayNum(d),
      isToday: iso === todayISO,
      isCurrentMonth: true,
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return { title: targetMonthYear, days, startOffset };
}

export const PERSIAN_WEEKDAYS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
