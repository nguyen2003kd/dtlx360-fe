export function isoDay(year: number, month: number, day: number) {
  return (
    String(year).padStart(4, '0') +
    '-' +
    String(month + 1).padStart(2, '0') +
    '-' +
    String(day).padStart(2, '0')
  );
}
export function monthCells(year: number, month: number) {
  const start = (new Date(year, month, 1).getDay() + 6) % 7;
  return Array.from({ length: start + new Date(year, month + 1, 0).getDate() }, (_, i) =>
    i < start ? null : isoDay(year, month, i - start + 1),
  );
}
