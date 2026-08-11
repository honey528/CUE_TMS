// Shared date/time display helpers so every module renders timestamps the
// same way: dates as dd/mm/yy, and times in 12-hour form without a leading
// zero on the hour (e.g. "8:12 PM" rather than "20:12" or "08:12 PM").
// Native <input type="date"> pickers are a browser control and always show
// a 4-digit year - that part can't be reduced to 2 digits from CSS/JS, so
// these helpers only affect dates/times we render ourselves (tables, the
// header clock, "Generated on" print lines, dashboard timestamps, etc).

function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const pad2 = (n) => String(n).padStart(2, "0");

export function formatDate(value) {
  const d = toDate(value);
  if (!d) return "NA";
  const day = pad2(d.getDate());
  const month = pad2(d.getMonth() + 1);
  const year = String(d.getFullYear()).slice(-2);
  return `${day}/${month}/${year}`;
}

export function formatTime(value) {
  const d = toDate(value);
  if (!d) return "NA";
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const minutes = pad2(d.getMinutes());
  return `${hours}:${minutes} ${ampm}`;
}

export function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return "NA";
  return `${formatDate(d)} ${formatTime(d)}`;
}
