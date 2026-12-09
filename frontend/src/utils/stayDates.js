const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(value) {
  const match = ISO_DATE.exec(String(value || ''));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= monthDays[month - 1];
}

export function addCalendarDays(value, amount = 1) {
  const match = ISO_DATE.exec(String(value || ''));
  if (!match || !isISODate(value) || !Number.isInteger(amount)) return '';
  let year = Number(match[1]);
  let month = Number(match[2]);
  let day = Number(match[3]);
  for (let i = 0; i < Math.abs(amount); i += 1) {
    day += Math.sign(amount);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (day > days[month - 1]) { day = 1; month += 1; if (month > 12) { month = 1; year += 1; } }
    else if (day < 1) { month -= 1; if (month < 1) { month = 12; year -= 1; } const priorLeap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0); day = [31, priorLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]; }
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function todayISO(offset = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return addCalendarDays(`${values.year}-${values.month}-${values.day}`, offset);
}

export function stayDateError(checkIn, checkOut, today = todayISO()) {
  if (!isISODate(checkIn) || !isISODate(checkOut)) return 'Choose valid check-in and check-out dates.';
  if (checkIn < today) return 'Check-in date cannot be in the past.';
  if (checkOut <= checkIn) return 'Check-out date must be after check-in date.';
  return '';
}
