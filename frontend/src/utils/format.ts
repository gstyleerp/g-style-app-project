const numberFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("ru-RU", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const formatNumber = (n: number): string =>
  numberFormat.format(n).replace(/[\u00a0\u202f]/g, " ");

export const parseNumber = (s: string): number =>
  Number(String(s).trim().replace(/\s/g, "").replace(",", "."));

export const isPositiveNumber = (s: string): boolean =>
  String(s).trim() !== "" &&
  Number.isFinite(parseNumber(s)) &&
  parseNumber(s) > 0;

export function formatDateTime(now: Date): { date: string; time: string } {
  return { date: dateFormat.format(now), time: timeFormat.format(now) };
}

export function materialCountText(n: number): string {
  const last = n % 10;
  const lastTwo = n % 100;
  const word =
    lastTwo >= 11 && lastTwo <= 14
      ? "материалов"
      : last === 1
        ? "материал"
        : last >= 2 && last <= 4
          ? "материала"
          : "материалов";
  return `(${n} ${word})`;
}
