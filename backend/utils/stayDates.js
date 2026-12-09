const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseISODate(value) {
  const match = ISO_DATE.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > monthDays[month - 1]) return null;
  return { year, month, day };
}

function formatISODate({ year, month, day }) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addCalendarDays(value, amount = 1) {
  const parts = parseISODate(value);
  if (!parts || !Number.isInteger(amount)) return '';
  let { year, month, day } = parts;
  const direction = Math.sign(amount);
  for (let i = 0; i < Math.abs(amount); i += 1) {
    day += direction;
    if (direction > 0) {
      const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      if (day > days[month - 1]) { day = 1; month += 1; if (month > 12) { month = 1; year += 1; } }
    } else if (day < 1) {
      month -= 1;
      if (month < 1) { month = 12; year -= 1; }
      const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
      day = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    }
  }
  return formatISODate({ year, month, day });
}

function todayInTimeZone(now = new Date(), timeZone = 'Asia/Kolkata') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function stayDatePairError(checkIn, checkOut) {
  if (!parseISODate(checkIn) || !parseISODate(checkOut)) return 'Please choose valid check-in and check-out dates.';
  if (checkOut <= checkIn) return 'Check-out date must be after check-in date.';
  return '';
}

function pastCheckInError(checkIn, now = new Date()) {
  if (parseISODate(checkIn) && checkIn < todayInTimeZone(now)) return 'Check-in date cannot be in the past.';
  return '';
}

module.exports = { parseISODate, addCalendarDays, todayInTimeZone, stayDatePairError, pastCheckInError };
