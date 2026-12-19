export type TripTime = { mode: 'depart' | 'arrive'; at: number };

export const minute = 60_000;

export function currentMinute() {
  return Math.floor(Date.now() / minute) * minute;
}

export function addDays(at: number, days: number) {
  const date = new Date(at);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

export function clock(at: number) {
  const date = new Date(at);
  return date.getHours() + ':' + String(date.getMinutes()).padStart(2, '0');
}

export function dayLabel(at: number, now = Date.now()) {
  const day = new Date(at);
  if (day.toDateString() === new Date(now).toDateString()) return 'Today';
  if (day.toDateString() === new Date(addDays(now, 1)).toDateString()) return 'Tomorrow';
  return day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function parseTime(day: number, hours: string, minutes: string, now = currentMinute()) {
  const date = new Date(day);
  if (!/^\d{1,2}$/.test(hours) || !/^\d{1,2}$/.test(minutes) || +hours > 23 || +minutes > 59) {
    return 'Enter a time from 00:00 to 23:59.';
  }
  const at = date.setHours(+hours, +minutes, 0, 0);
  if (date.getHours() !== +hours || date.getMinutes() !== +minutes) return 'This local time does not exist on this day.';
  if (at < now) return 'Choose a time from now onward.';
  if (at > addDays(now, 7)) return 'Choose a time within the next seven days.';
  return at;
}
