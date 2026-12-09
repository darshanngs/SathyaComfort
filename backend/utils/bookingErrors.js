const clientErrorPatterns = [
  /^Please choose valid check-in and check-out dates\./,
  /^Check-out date must be after check-in date\./,
  /^Maximum stay duration is 60 nights\./,
  /^Check-in date cannot be in the past\./,
  /^Please select between 1 and 10 rooms\./,
  /^Selected room category is unavailable\./,
  /^This room category allows a maximum of/
];

function getBookingErrorResponse(error, fallback = 'The booking service is temporarily unavailable. Please try again.') {
  if (error.statusCode) return { status: error.statusCode, message: error.message };
  if (/^(Only \d+ .* room\(s\) available|Sold out or insufficient)/.test(error.message || '')) {
    return { status: 409, message: error.message };
  }
  if (clientErrorPatterns.some((pattern) => pattern.test(error.message || ''))) {
    return { status: 400, message: error.message };
  }
  if (error.name === 'MongoServerSelectionError' || error.name === 'MongooseServerSelectionError') {
    return { status: 503, message: 'The hotel database is temporarily unavailable. Please try again shortly.' };
  }
  return { status: 503, message: fallback };
}

module.exports = { getBookingErrorResponse };
