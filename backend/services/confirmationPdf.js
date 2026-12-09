function safeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/([\\()])/g, '\\$1');
}

function text(x, y, value, size = 10, font = 'F1', color = '0.12 0.16 0.22') {
  return `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm (${safeText(value)}) Tj ET\n`;
}

function money(value) {
  const amount = Number(value || 0);
  return `INR ${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  if (!value) return 'Not available';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function makeConfirmationPdf(booking, settings = {}) {
  const hotelName = settings.hotelName || 'Hotel Sathya Comfort';
  const address = settings.address || 'Shivajinagar, Bengaluru';
  const phone = settings.phone || '7022637171';
  const email = settings.email || 'sathyacomfort@gmail.com';
  const roomRate = booking.nightlyBreakdown?.[0]?.ratePerRoom
    ?? (booking.nights && booking.numberOfRooms ? Number(booking.subTotal || 0) / booking.nights / booking.numberOfRooms : 0);
  const confirmed = booking.confirmedAt ? new Date(booking.confirmedAt) : new Date(booking.updatedAt || Date.now());
  const confirmationDate = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }).format(confirmed);
  const lines = [];

  // Restrained navy and gold hotel styling, drawn directly into a standard PDF page.
  lines.push('0.08 0.16 0.25 rg 0 690 595 152 re f');
  lines.push('0.78 0.61 0.32 rg 0 682 595 8 re f');
  lines.push('0.78 0.61 0.32 RG 40 752 48 48 re S');
  lines.push(text(54, 767, 'SC', 16, 'F2', '0.95 0.95 0.95'));
  lines.push(text(108, 786, hotelName, 23, 'F2', '1 1 1'));
  lines.push(text(108, 764, address, 10, 'F1', '0.9 0.92 0.94'));
  lines.push(text(108, 746, `Phone: ${phone}   Email: ${email}`, 9, 'F1', '0.9 0.92 0.94'));
  lines.push(text(40, 650, 'BOOKING CONFIRMATION', 15, 'F2', '0.08 0.16 0.25'));
  lines.push(text(40, 627, `Booking ID: ${booking.bookingId}`, 11, 'F2'));
  lines.push(text(350, 627, `Confirmed: ${confirmationDate}`, 10));
  lines.push('0.82 0.84 0.86 RG 40 615 m 555 615 l S');

  const detailRows = [
    ['Guest name', booking.guestName, 'Mobile number', booking.phone],
    ['Email', booking.email, 'Room category', booking.roomType === 'NON_AC' ? 'Non-AC' : 'AC'],
    ['Rooms', booking.numberOfRooms, 'Adults / children', `${booking.adults ?? booking.guests ?? 0} / ${booking.children || 0}`],
    ['Check-in', formatDate(booking.checkIn), 'Check-out', formatDate(booking.checkOut)],
    ['Total nights', booking.nights, 'Price per room / night', money(roomRate)]
  ];
  let y = 584;
  for (const [label1, value1, label2, value2] of detailRows) {
    lines.push(text(42, y, label1.toUpperCase(), 8, 'F2', '0.38 0.42 0.46'));
    lines.push(text(42, y - 17, value1, 10));
    lines.push(text(310, y, label2.toUpperCase(), 8, 'F2', '0.38 0.42 0.46'));
    lines.push(text(310, y - 17, value2, 10));
    y -= 57;
  }

  lines.push('0.95 0.96 0.97 rg 40 211 515 105 re f');
  lines.push(text(58, 292, 'PRICE SUMMARY', 10, 'F2', '0.08 0.16 0.25'));
  lines.push(text(58, 268, 'Room subtotal', 10));
  lines.push(text(430, 268, money(booking.subTotal), 10));
  lines.push(text(58, 247, `GST (${Number(booking.gstRate ?? 5)}%)`, 10));
  lines.push(text(430, 247, money(booking.gstAmount), 10));
  lines.push('0.78 0.61 0.32 RG 58 236 m 537 236 l S');
  lines.push(text(58, 218, 'TOTAL BOOKING AMOUNT', 11, 'F2', '0.08 0.16 0.25'));
  lines.push(text(420, 218, money(booking.totalAmount), 12, 'F2', '0.08 0.16 0.25'));

  lines.push('0.08 0.16 0.25 rg 40 165 515 28 re f');
  lines.push(text(55, 175, 'BOOKING STATUS: CONFIRMED', 11, 'F2', '1 1 1'));
  lines.push(text(42, 137, 'Payment policy', 9, 'F2'));
  lines.push(text(42, 121, 'No advance payment is required. Pay at the hotel as agreed with management.', 9));
  lines.push('0.82 0.84 0.86 RG 40 85 m 555 85 l S');
  lines.push(text(42, 65, `${hotelName}  |  ${phone}  |  ${email}`, 8, 'F1', '0.38 0.42 0.46'));
  lines.push(text(42, 48, 'We look forward to welcoming you.', 8, 'F1', '0.38 0.42 0.46'));

  const stream = lines.join('');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}endstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

module.exports = { makeConfirmationPdf };
