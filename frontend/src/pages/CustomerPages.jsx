import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api, { API_BASE_URL } from '../services/api';
import { connectEventStream } from '../services/eventStream';
import { addCalendarDays, stayDateError, todayISO } from '../utils/stayDates';

function bookingLookupError(error, bookingId) {
  const status = error.response?.status;
  if (status === 403) return 'The mobile number verification did not match this booking. Re-enter the number used when booking.';
  if (status === 404) return `Booking ${bookingId} was not found. Check the booking ID and try again.`;
  if (status >= 500) return `Booking status service returned HTTP ${status}. Please retry shortly.`;
  if (status) return error.response?.data?.message || `Booking lookup returned HTTP ${status}.`;
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'Booking status request timed out. It will retry automatically.';
  return `Could not reach ${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}. Check your connection; the booking ID is still saved on this page.`;
}
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function HomePage() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [checkIn, setCheckIn] = useState(todayISO(0));
  const [checkOut, setCheckOut] = useState(todayISO(1));
  const [roomType, setRoomType] = useState('AC');
  const [numberOfRooms, setNumberOfRooms] = useState(1);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    api.get('/rooms').then((r) => setRooms(r.data.rooms || [])).catch(() => {});
  }, []);

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const dateError = stayDateError(checkIn, checkOut);
    if (dateError) {
      setSearchError(dateError);
      return;
    }
    setSearchError('');
    navigate(`/booking?checkIn=${checkIn}&checkOut=${checkOut}&roomType=${roomType}&rooms=${numberOfRooms}`);
  };

  const amenities = [
    ['◉', 'Comfortable rooms', 'Choose an AC or Non-AC room for your city stay.'],
    ['⌁', 'Wi-Fi access', 'Stay connected during your visit.'],
    ['♨', 'Hot water', 'Hot water facility for a refreshing start.'],
    ['⌂', 'Parking', 'Car and two-wheeler parking facilities.'],
    ['✧', 'Room assistance', 'Our team is available to help with your stay.'],
    ['♡', 'Welcoming stays', 'Room options for families, couples and business travellers.']
  ];

  return (
    <div className="home-redesign">
      <section className="sc-hero">
        <div className="sc-hero-copy">
          <span className="sc-kicker">A CITY STAY WITH A WARMER WELCOME</span>
          <p className="sc-location-line">SHIVAJINAGAR · BENGALURU</p>
          <h1>Make yourself<br /><em>at home in the city.</em></h1>
          <p className="sc-hero-description">
            A comfortable place to pause, recharge and explore Bengaluru.
            Find a welcoming stay at Hotel Sathya Comfort, close to the energy
            of Shivajinagar and the heart of the city.
          </p>
          <div className="sc-hero-actions">
            <Link className="sc-button sc-button-primary" to="/booking">Plan your stay <span>↗</span></Link>
            <Link className="sc-text-link" to="/rooms">Explore rooms <span>→</span></Link>
          </div>
          <div className="sc-trust-row">
            <span><b>01</b> AC & Non-AC options</span>
            <span><b>02</b> No advance payment</span>
            <span><b>03</b> Booking confirmed by our team</span>
          </div>
        </div>
        <div className="sc-hero-visual">
          <div className="sc-image-main">
            <img src="/assets/hotel-exterior.jpeg" alt="Hotel Sathya Comfort exterior in Shivajinagar, Bengaluru" />
          </div>
          <div className="sc-image-inset">
            <img src="/assets/room-ac.jpeg" alt="Comfortable AC guest room at Hotel Sathya Comfort" />
            <span>YOUR ROOM, YOUR COMFORT</span>
          </div>
          <div className="sc-photo-note">A welcoming stay<br />in the heart of the city.</div>
        </div>
      </section>

      <section className="sc-booking-panel">
        <div className="sc-booking-intro">
          <span className="sc-kicker">START HERE</span>
          <h2>When are you<br />staying with us?</h2>
          <p>Choose your dates and room preference to continue.</p>
        </div>
        <form className="sc-booking-form" onSubmit={handleQuickSearch}>
          <label>CHECK IN<input type="date" min={todayISO(0)} value={checkIn} onChange={(e) => { const next = e.target.value; setSearchError(''); setCheckIn(next); if (checkOut <= next) setCheckOut(addCalendarDays(next, 1)); }} required /></label>
          <label>CHECK OUT<input type="date" min={addCalendarDays(checkIn, 1)} value={checkOut} onChange={(e) => { setSearchError(''); setCheckOut(e.target.value); }} required /></label>
          <label>ROOM TYPE<select value={roomType} onChange={(e) => setRoomType(e.target.value)}><option value="AC">AC Room</option><option value="NON_AC">Non-AC Room</option></select></label>
          <label>ROOMS<select value={numberOfRooms} onChange={(e) => setNumberOfRooms(Number(e.target.value))}>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'Room' : 'Rooms'}</option>)}</select></label>
          <button className="sc-button sc-button-gold" type="submit">Check availability <span>→</span></button>
        </form>
        {searchError && <div className="alert alert-error" role="alert">{searchError}</div>}
      </section>

      <section className="sc-intro-section">
        <div className="sc-section-label"><span>01</span><span>THE SATHYA COMFORT EXPERIENCE</span></div>
        <div className="sc-intro-grid">
          <h2>Good days begin<br />with a <em>good stay.</em></h2>
          <div>
            <p>Whether you are visiting for work, spending time with family or discovering Bengaluru, we want your stay to feel easy and comfortable.</p>
            <p>Choose the room that suits you, get in touch with our team whenever you need assistance, and enjoy a convenient base in Shivajinagar.</p>
            <Link className="sc-underlined-link" to="/about">Get to know us <span>↗</span></Link>
          </div>
        </div>
      </section>

      <section className="sc-rooms-section">
        <div className="sc-section-heading">
          <div><span className="sc-kicker">REST YOUR WAY</span><h2>Find your kind of comfort.</h2></div>
          <Link className="sc-underlined-link" to="/rooms">View all room details <span>↗</span></Link>
        </div>
        {rooms.length > 0 ? (
          <div className="sc-room-grid">
            {rooms.map((room, index) => (
              <article className="sc-room-card" key={room.roomType}>
                <div className="sc-room-image">
                  <img src={room.roomType === 'AC' ? '/assets/room-ac.jpeg' : '/assets/room-non-ac.jpeg'} alt={room.displayName} />
                  <span>{index === 0 ? 'A COOLER RETREAT' : 'SIMPLE CITY COMFORT'}</span>
                </div>
                <div className="sc-room-content">
                  <div className="sc-room-title-row"><span className="sc-room-number">0{index + 1}</span><h3>{room.displayName}</h3></div>
                  <p>{room.description}</p>
                  <div className="sc-room-meta"><span>For a relaxed city stay</span><b>From {fmtINR(room.basePrice)} / night</b></div>
                  <div className="sc-room-actions">
                    <Link className="sc-button sc-button-primary" to={`/booking?roomType=${room.roomType}`}>Choose this room ↗</Link>
                    <Link className="sc-room-details" to={`/rooms/${room.roomType}`}>Details</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="sc-room-empty">
            <p>Explore our AC and Non-AC room options.</p>
            <Link className="sc-button sc-button-primary" to="/rooms">Explore rooms ↗</Link>
            <small>Live room prices and availability appear when the booking service is connected.</small>
          </div>
        )}
      </section>

      <section className="sc-amenities-section">
        <div className="sc-amenities-heading"><span className="sc-kicker">THE LITTLE THINGS MATTER</span><h2>Thoughtful comforts<br /><em>for your time away.</em></h2></div>
        <div className="sc-amenities-grid">
          {amenities.map(([icon, title, description], index) => (
            <article className="sc-amenity" key={title}><span className="sc-amenity-index">0{index + 1}</span><span className="sc-amenity-icon">{icon}</span><h3>{title}</h3><p>{description}</p></article>
          ))}
        </div>
      </section>

      <section className="sc-location-section">
        <div className="sc-location-photo"><img src="/assets/hotel-exterior.jpeg" alt="Hotel building in Bengaluru" /><span>YOUR STAY IN SHIVAJINAGAR</span></div>
        <div className="sc-location-copy">
          <span className="sc-kicker">02 · WELL CONNECTED</span>
          <h2>Step out and<br /><em>discover the city.</em></h2>
          <p>Find us at 21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051.</p>
          <div className="sc-nearby-points"><span>Shivajinagar Bus Station</span><span>M.G. Road</span><span>Cubbon Park</span><span>M. Chinnaswamy Stadium</span></div>
          <a className="sc-underlined-link" href="https://www.google.com/maps/search/?api=1&query=21%2F1%20Dharmaraja%20Koil%20St%2C%20Bharati%20Nagar%2C%20Shivaji%20Nagar%2C%20Bengaluru%20560051" target="_blank" rel="noreferrer">Get directions <span>↗</span></a>
        </div>
      </section>

      <section className="sc-contact-cta">
        <span className="sc-kicker">WE'RE HERE TO HELP</span>
        <h2>Your Bengaluru stay<br /><em>starts with a hello.</em></h2>
        <p>Have a question or need help choosing a room? Talk to our team.</p>
        <div><a className="sc-button sc-button-light" href="tel:+917022637171">Call 7022637171</a><a className="sc-cta-email" href="mailto:sathyacomfort@gmail.com">sathyacomfort@gmail.com ↗</a></div>
      </section>
    </div>
  );
}

export function AboutPage() {
  return (
    <section className="section container">
      <span className="eyebrow">ABOUT HOTEL SATHYA COMFORT</span>
      <h1 className="serif" style={{ fontSize: 38 }}>Hospitality in the Heart of Shivajinagar</h1>
      <p style={{ lineHeight: 1.8, color: 'var(--muted)', maxWidth: 780 }}>
        Located at 21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051, Hotel Sathya
        Comfort offers clean, well-maintained AC and Non-AC rooms for families, couples, and business travelers.
      </p>
      <div className="card-grid" style={{ marginTop: 28 }}>
        <div className="card card-body"><h3 className="serif">24/7 Hot Water & Wi-Fi</h3><p>High-speed internet and round-the-clock hot water in every room.</p></div>
        <div className="card card-body"><h3 className="serif">Car & Bike Parking</h3><p>Convenient parking facilities available for two-wheelers and cars.</p></div>
        <div className="card card-body"><h3 className="serif">Direct Assistance</h3><p>Call our front desk anytime at 7022637171 or email sathyacomfort@gmail.com.</p></div>
      </div>
    </section>
  );
}

export function RoomsPage() {
  const [rooms, setRooms] = useState([]);
  useEffect(() => {
    api.get('/rooms').then((r) => setRooms(r.data.rooms || []));
  }, []);
  return (
    <section className="section container">
      <span className="eyebrow">ROOM CATEGORIES</span>
      <h1 className="serif" style={{ fontSize: 38 }}>AC & Non-AC Rooms</h1>
      <div className="card-grid">
        {rooms.map((r) => (
          <div className="card" key={r.roomType}>
            <img src={r.roomType === 'AC' ? '/assets/room-ac.jpeg' : '/assets/room-non-ac.jpeg'} alt={r.displayName} />
            <div className="card-body">
              <h2 className="serif">{r.displayName}</h2>
              <p style={{ fontSize: 13, color: 'var(--muted)' }}>{r.description}</p>
              <p><b>Base Nightly Rate:</b> {fmtINR(r.basePrice)} (for 2 guests; ₹300/extra guest)</p>
              <div style={{ display: 'flex', gap: 10 }}>
                <Link className="btn" to={`/booking?roomType=${r.roomType}`}>Reserve Room</Link>
                <Link className="btn btn-outline" to={`/rooms/${r.roomType}`}>Details</Link>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function RoomDetailsPage() {
  const { type } = useParams();
  const [room, setRoom] = useState(null);
  useEffect(() => {
    api.get('/rooms').then((r) => {
      const found = (r.data.rooms || []).find((x) => x.roomType === type);
      setRoom(found || null);
    });
  }, [type]);

  if (!room) return <section className="section container"><p>Loading room details...</p></section>;

  return (
    <section className="section container">
      <span className="eyebrow">ROOM SPECIFICATION</span>
      <h1 className="serif" style={{ fontSize: 38 }}>{room.displayName}</h1>
      <div className="card-grid">
        <img
          src={room.roomType === 'AC' ? '/assets/room-ac.jpeg' : '/assets/room-non-ac.jpeg'}
          alt={room.displayName}
          style={{ width: '100%', borderRadius: 4, border: '1px solid var(--line)' }}
        />
        <div className="card card-body">
          <h3 className="serif">Tariff & Occupancy</h3>
          <p>{room.description}</p>
          <ul>
            <li>Base Rate: <b>{fmtINR(room.basePrice)}</b> per night (date-wise dynamic rates may apply)</li>
            <li>Base Occupancy: {room.baseOccupancy} Guests (Max {room.maxOccupancy} Guests)</li>
            <li>Extra Guest Charge: ₹{room.extraGuestCharge} per night</li>
            {(room.amenities || []).map((a) => <li key={a}>{a}</li>)}
          </ul>
          <Link className="btn" to={`/booking?roomType=${room.roomType}`}>Book {room.displayName}</Link>
        </div>
      </div>
    </section>
  );
}

export function AvailabilityPage() {
  const [from, setFrom] = useState(todayISO(0));
  const [to, setTo] = useState(todayISO(10));
  const [dates, setDates] = useState([]);
  const [error, setError] = useState('');
  const streamConnectedRef = useRef(false);

  const loadDates = () => {
    setError('');
    api
      .get('/rooms/rates', { params: { from, to } })
      .then((r) => setDates(r.data.dates || []))
      .catch((e) => setError(e.response?.data?.message || 'Could not load availability.'));
  };

  useEffect(() => {
    loadDates();
    const stopStream = connectEventStream({
      url: `${API_BASE_URL}/events/inventory`,
      onConnectionChange: (connected) => {
        streamConnectedRef.current = connected;
        if (connected) loadDates();
      },
      onEvent: (event, payload) => {
        if (!['inventory:updated', 'rates:updated'].includes(event)) return;
        if ((payload.dates || []).some((item) => item.date >= from && item.date <= to)) loadDates();
      }
    });
    const poll = setInterval(() => { if (!streamConnectedRef.current) loadDates(); }, 10000);
    return () => { clearInterval(poll); stopStream(); };
  }, [from, to]);

  return (
    <section className="section container">
      <span className="eyebrow">LIVE DATE-WISE INVENTORY</span>
      <h1 className="serif" style={{ fontSize: 36 }}>Room Availability & Nightly Rates</h1>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', marginBottom: 20 }}>
        <label className="field">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn" onClick={loadDates}>Check Dates</button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>AC Room Rate</th>
              <th>AC Available</th>
              <th>Non-AC Room Rate</th>
              <th>Non-AC Available</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {dates.map((d) => (
              <tr key={d.date}>
                <td><b>{d.date}</b></td>
                <td>{fmtINR(d.AC.rate)}</td>
                <td>
                  <span className={`badge ${d.AC.availableRooms > 0 ? '' : 'badge-danger'}`}>
                    {d.AC.availableRooms > 0 ? `${d.AC.availableRooms} available` : 'Sold out'}
                  </span>
                </td>
                <td>{fmtINR(d.NON_AC.rate)}</td>
                <td>
                  <span className={`badge ${d.NON_AC.availableRooms > 0 ? '' : 'badge-danger'}`}>
                    {d.NON_AC.availableRooms > 0 ? `${d.NON_AC.availableRooms} available` : 'Sold out'}
                  </span>
                </td>
                <td>
                  <Link className="btn btn-sm" to={`/booking?checkIn=${d.date}`}>Book</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function BookingPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState(params.get('checkIn') || todayISO(0));
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || addCalendarDays(params.get('checkIn') || todayISO(0), 1));
  const [roomType, setRoomType] = useState(params.get('roomType') || 'AC');
  const [numberOfRooms, setNumberOfRooms] = useState(Number(params.get('rooms') || 1));
  const [adults, setAdults] = useState(2);
  const [childAges, setChildAges] = useState([]);
  const guests = adults + childAges.length;
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submissionLockRef = useRef(false);
  const quoteRequestRef = useRef(0);
  const refreshQuoteRef = useRef(null);
  const streamConnectedRef = useRef(false);

  useEffect(() => {
    setError('');
    const refreshQuote = () => {
      const requestId = ++quoteRequestRef.current;
      if (!checkIn || !checkOut) {
        setQuote(null);
        setError('');
        return Promise.resolve();
      }
      const dateError = stayDateError(checkIn, checkOut);
      if (dateError) {
        setQuote(null);
        setError(dateError);
        return Promise.resolve();
      }
      setError('');
      return api
        .get('/rooms/availability', { params: { checkIn, checkOut, roomType, numberOfRooms, guests, adults, childAges: childAges.join(',') } })
        .then((r) => {
          if (requestId === quoteRequestRef.current) setQuote(r.data.results?.[roomType] || null);
        })
        .catch((e) => {
          if (requestId === quoteRequestRef.current) {
            setQuote(null);
            const apiMessage = e.response?.data?.message;
            console.error('Availability request failed:', {
              baseURL: e.config?.baseURL,
              path: e.config?.url,
              method: e.config?.method,
              status: e.response?.status,
              message: e.message,
              response: e.response?.data
            });
            setError(apiMessage || (e.response
              ? `Availability service returned HTTP ${e.response.status}. Please try again shortly.`
              : `Could not reach the availability service at ${API_BASE_URL}. Check your connection and try again.`));
          }
        });
    };
    refreshQuoteRef.current = refreshQuote;
    refreshQuote();
  }, [checkIn, checkOut, roomType, numberOfRooms, adults, childAges]);

  useEffect(() => {
    const updateForDates = (event, payload) => {
      if (!['inventory:updated', 'rates:updated'].includes(event)) return;
      const relevant = (payload.dates || []).some((item) => item.date >= checkIn && item.date < checkOut && item[roomType]);
      if (relevant) refreshQuoteRef.current?.();
    };
    const stopStream = connectEventStream({
      url: `${API_BASE_URL}/events/inventory`,
      onConnectionChange: (connected) => {
        streamConnectedRef.current = connected;
        if (connected) refreshQuoteRef.current?.();
      },
      onEvent: updateForDates
    });
    const poll = setInterval(() => {
      if (!streamConnectedRef.current) refreshQuoteRef.current?.();
    }, 10000);
    return () => { clearInterval(poll); stopStream(); };
  }, [checkIn, checkOut, roomType]);

  const submitBooking = async () => {
    if (submissionLockRef.current) return;
    const dateError = stayDateError(checkIn, checkOut);
    if (dateError) {
      setError(dateError);
      return;
    }
    if (!guestName || !phone || !email) {
      setError('Please enter guest full name, mobile number, and email address.');
      return;
    }
    submissionLockRef.current = true;
    setSubmitting(true);
    setError('');
    const payload = {
      guestName, phone, email, city, specialRequests, roomType, numberOfRooms,
      guests, adults, childAges, checkIn, checkOut
    };
    const draftKey = 'sc_booking_request';
    let retry = null;
    try { retry = JSON.parse(sessionStorage.getItem(draftKey) || 'null'); } catch {}
    const fingerprint = JSON.stringify(payload);
    const idempotencyKey = retry?.fingerprint === fingerprint
      ? retry.key
      : (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
    sessionStorage.setItem(draftKey, JSON.stringify({ fingerprint, key: idempotencyKey }));
    try {
      let response;
      let submissionError;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, attempt * 700));
        try {
          response = await api.post('/bookings', payload, { headers: { 'Idempotency-Key': idempotencyKey } });
          const body = response.data;
          if ((body?.booking?.bookingId || body?.bookingId) && (body?.booking?.bookingStatus || body?.bookingStatus)) break;
          submissionError = new Error(`Booking API returned HTTP ${response.status} without a valid booking ID and status.`);
          response = null;
        } catch (requestError) {
          submissionError = requestError;
          if (requestError.response && requestError.response.status < 500) throw requestError;
        }
      }
      if (!response) {
        const uncertain = !submissionError?.response || submissionError.response.status >= 500;
        const detail = submissionError?.response?.data?.message || submissionError?.message;
        const message = uncertain
          ? `We could not verify the booking response${detail ? ` (${detail})` : ''}. Your request may have been saved; retry this same form to check safely, or use Track a booking before submitting a different request.`
          : detail || 'Booking could not be completed. Please try again.';
        throw new Error(message, { cause: submissionError });
      }
      const { data } = response;
      const booking = data.booking || data;
      sessionStorage.removeItem(draftKey);
      sessionStorage.setItem(`sc_booking_phone:${booking.bookingId}`, phone);
      navigate(`/confirmation/${booking.bookingId}`, { state: { booking, phone } });
    } catch (e) {
      console.error('Booking submission failed:', {
        baseURL: e.config?.baseURL || e.cause?.config?.baseURL,
        path: e.config?.url || e.cause?.config?.url,
        method: e.config?.method || e.cause?.config?.method,
        status: e.response?.status || e.cause?.response?.status,
        message: e.message,
        cause: e.cause?.message,
        response: e.response?.data || e.cause?.response?.data
      });
      setError(e.response?.data?.message || e.cause?.response?.data?.message || e.message || 'Booking could not be completed. Please try again.');
    } finally {
      submissionLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="section container">
      <span className="eyebrow">RESERVE YOUR STAY</span>
      <h1 className="serif" style={{ fontSize: 36 }}>Hotel Sathya Comfort — Room Booking</h1>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card-grid" style={{ alignItems: 'start' }}>
        <div className="card card-body">
          <h3 className="serif">1. Stay & Guest Details</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <label className="field">Check-in<input type="date" min={todayISO(0)} value={checkIn} onChange={(e) => { const next = e.target.value; setCheckIn(next); if (checkOut <= next) setCheckOut(addCalendarDays(next, 1)); }} /></label>
            <label className="field">Check-out<input type="date" min={addCalendarDays(checkIn, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label>
            <label className="field">
              Room Category
              <select value={roomType} onChange={(e) => setRoomType(e.target.value)}>
                <option value="AC">AC Room</option>
                <option value="NON_AC">Non-AC Room</option>
              </select>
            </label>
            <label className="field">
              Number of Rooms
              <select value={numberOfRooms} onChange={(e) => setNumberOfRooms(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n} disabled={quote ? n > quote.minAvailable : false}>{n}</option>)}
              </select>
            </label>
            <label className="field">Adults<select value={adults} onChange={(e) => setAdults(Number(e.target.value))}>{[1,2,3,4,5,6,7,8,9,10].map((n) => <option key={n} value={n}>{n} Adult(s)</option>)}</select></label>
            <label className="field">Children<select value={childAges.length} onChange={(e) => setChildAges(Array.from({ length: Number(e.target.value) }, (_, i) => childAges[i] ?? 5))}>{[0,1,2,3,4].map((n) => <option key={n} value={n}>{n} Child(ren)</option>)}</select></label>
            {childAges.map((age, index) => <label className="field" key={index}>Child {index + 1} age<select value={age} onChange={(e) => setChildAges((prev) => prev.map((v, i) => i === index ? Number(e.target.value) : v))}>{Array.from({length:18}, (_, n) => <option key={n} value={n}>{n} years</option>)}</select></label>)}
            <label className="field">City<input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Bengaluru" /></label>
          </div>

          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            <label className="field">Guest Full Name *<input value={guestName} onChange={(e) => setGuestName(e.target.value)} required /></label>
            <label className="field">Mobile Number *<input type="tel" inputMode="numeric" pattern="[0-9+() -]{10,16}" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit mobile number" required /></label>
            <label className="field">Email Address *<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label className="field">Special Requests<textarea rows="2" value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)} /></label>
          </div>
        </div>

        <div className="card card-body">
          <h3 className="serif">2. Date-wise Tariff & Booking</h3>
          {quote ? (
            <>
              <div className={`alert ${quote.available ? 'alert-success' : 'alert-error'}`}>
                {quote.available
                  ? `Available (${quote.minAvailable} room(s) left across all ${quote.nights} night(s))`
                  : `Sold out / insufficient rooms (only ${quote.minAvailable} available)`}
              </div>

              <div className="table-wrap" style={{ marginBottom: 14 }}>
                <table>
                  <thead><tr><th>Night</th><th>Rate/Room</th><th>Rooms</th><th>Night Total</th></tr></thead>
                  <tbody>
                    {quote.nightlyBreakdown.map((n) => (
                      <tr key={n.date}>
                        <td>{n.date}</td>
                        <td>{fmtINR(n.ratePerRoom)}</td>
                        <td>{n.rooms}</td>
                        <td>{fmtINR(n.nightTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p>Extra guest charges: <b>{fmtINR(quote.nightlyBreakdown.reduce((sum, night) => sum + Number(night.extraGuestCharge || 0), 0))}</b></p>
              <p>Subtotal: <b>{fmtINR(quote.subTotal)}</b></p>
              <p>GST ({quote.gstRate}%): <b>{fmtINR(quote.gstAmount)}</b></p>
              <p style={{ fontSize: 18 }}>Total Stay Amount: <b>{fmtINR(quote.totalAmount)}</b></p>
              <p className="booking-note">No advance payment required. Your request will be reviewed by our hotel management team. Room rent includes up to 2 guests and 1 child below 7 years per room; additional chargeable guests (7 years and above) are ₹300 per person per night.</p>
              <button className="btn" style={{ width: '100%' }} disabled={!quote.available || submitting} onClick={submitBooking}>
                {submitting ? 'Submitting Request…' : 'Book Room — Submit Request'}
              </button>
            </>
          ) : (
            <p>Select valid check-in and check-out dates to view exact nightly rates.</p>
          )}
        </div>
      </div>
    </section>
  );
}

export function ConfirmationPage() {
  const { bookingId } = useParams();
  const location = useLocation();
  const submittedBooking = location.state?.booking?.bookingId === bookingId ? location.state.booking : null;
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupRetry, setLookupRetry] = useState(0);
  const [statusFresh, setStatusFresh] = useState(false);
  const [confirmationPdfUrl, setConfirmationPdfUrl] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [pdfRetry, setPdfRetry] = useState(0);
  const latestStatusRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    // Migrate sessions created before phone storage was scoped by booking ID.
    // The API still verifies the pair, so an old value cannot reveal another booking.
    const phone = verifiedPhone
      || location.state?.phone
      || submittedBooking?.phone
      || sessionStorage.getItem(`sc_booking_phone:${bookingId}`)
      || sessionStorage.getItem('sc_booking_phone')
      || '';
    const initialBooking = location.state?.booking?.bookingId === bookingId ? location.state.booking : null;
    // Router state is the submission receipt and can be stale. Only a successful
    // verified API lookup is allowed to establish the status shown here.
    latestStatusRef.current = '';
    setBooking(null);
    setStatusFresh(false);
    setVerificationRequired(false);
    setLookupError('');
    setLoading(true);

    let pollingTimer;
    let requestInFlight = false;
    let verificationDenied = false;
    let stopBookingStream = () => {};
    const terminal = (status) => ['CONFIRMED', 'CANCELLED', 'REJECTED', 'COMPLETED'].includes(status);

    const loadLatestBooking = async (background = false) => {
      if (requestInFlight) return;
      requestInFlight = true;
      if (!background && !initialBooking) setLoading(true);
      let lastError;
      try {
        const retryDelays = [0, 300, 800];
        for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
          if (retryDelays[attempt]) await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
          if (cancelled) return;
          try {
            const response = await api.get(`/bookings/${encodeURIComponent(bookingId)}`, {
              headers: { 'Cache-Control': 'no-cache', 'X-Booking-Phone': phone },
              signal: controller.signal
            });
            if (!response.data?.booking?.bookingId) throw new Error('The booking service returned an incomplete booking response.');
            if (cancelled) return;
            latestStatusRef.current = response.data.booking.bookingStatus;
            verificationDenied = false;
            setVerificationRequired(false);
            setLookupError('');
            setStatusFresh(true);
            setBooking(response.data.booking);
            if (phone) sessionStorage.setItem(`sc_booking_phone:${bookingId}`, phone);
            if (terminal(response.data.booking.bookingStatus)) {
              clearTimeout(pollingTimer);
              stopBookingStream();
            }
            return;
          } catch (fetchError) {
            if (cancelled || controller.signal.aborted) return;
            lastError = fetchError;
            const status = fetchError.response?.status;
            const temporary = !status || status === 408 || status === 429 || status >= 500;
            if (!temporary || attempt === retryDelays.length - 1) break;
          }
        }

        if (cancelled) return;
        console.error('Booking confirmation refresh failed:', {
          bookingId,
          status: lastError?.response?.status,
          message: lastError?.message,
          response: lastError?.response?.data
        });
        if (lastError?.response?.status === 403) {
          verificationDenied = true;
          setVerificationRequired(true);
          setStatusFresh(false);
          clearTimeout(pollingTimer);
        } else {
          setStatusFresh(false);
          setLookupError(bookingLookupError(lastError, bookingId));
        }
        // Keep the last displayed booking/status; transient lookup failures stay in the console.
      } finally {
        requestInFlight = false;
      }
    };

    const schedulePolling = () => {
      clearTimeout(pollingTimer);
      // Keep the verified MongoDB lookup running even while the event stream is
      // connected. The stream is process-local and may miss an update when an
      // admin request is handled by another backend instance or an event is lost.
      // Polling is the reconciliation path that guarantees the page converges.
      if (cancelled || document.hidden || verificationDenied || terminal(latestStatusRef.current)) return;
      pollingTimer = setTimeout(() => {
        loadLatestBooking(true).finally(schedulePolling);
      }, 5000);
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimeout(pollingTimer);
      } else if (!verificationDenied && !terminal(latestStatusRef.current)) {
        clearTimeout(pollingTimer);
        loadLatestBooking(true).finally(schedulePolling);
      }
    };
    if (phone) {
      stopBookingStream = connectEventStream({
        url: `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/events`,
        headers: { 'X-Booking-Phone': phone },
        onConnectionChange: (connected) => {
          if (!connected) schedulePolling();
        },
        onEvent: (event, payload) => {
          if (event !== 'booking:status' || payload.bookingId !== bookingId) return;
          // Events are hints only. Refresh the verified MongoDB-backed status endpoint.
          loadLatestBooking(true).finally(schedulePolling);
        }
      });
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    loadLatestBooking().finally(() => {
      if (cancelled) return;
      setLoading(false);
      schedulePolling();
    });
    return () => {
      cancelled = true;
      clearTimeout(pollingTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      stopBookingStream();
      controller.abort();
    };
  }, [bookingId, location.state, verifiedPhone, lookupRetry]);

  const pdfPhone = verifiedPhone
    || location.state?.phone
    || submittedBooking?.phone
    || sessionStorage.getItem(`sc_booking_phone:${bookingId}`)
    || sessionStorage.getItem('sc_booking_phone')
    || '';
  useEffect(() => {
    if (booking?.bookingStatus !== 'CONFIRMED' || !pdfPhone) return undefined;
    let cancelled = false;
    let createdUrl = '';
    setPdfError('');
    api.get(`/bookings/${encodeURIComponent(bookingId)}/confirmation.pdf`, {
      headers: { 'X-Booking-Phone': pdfPhone, 'Cache-Control': 'no-cache' },
      responseType: 'blob'
    }).then((response) => {
      if (cancelled) return;
      createdUrl = URL.createObjectURL(response.data);
      setConfirmationPdfUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return createdUrl;
      });
    }).catch((error) => {
      console.error('Booking confirmation PDF generation failed:', { bookingId, status: error.response?.status, message: error.message });
      if (!cancelled) setPdfError(error.response?.data?.message || 'The booking is confirmed, but the PDF could not be generated. Please retry.');
    });
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [booking?.bookingStatus, bookingId, pdfPhone, pdfRetry]);

  if (loading && !booking) return <section className="section container" aria-live="polite">Loading reservation summary...</section>;
  if (!booking) return (
    <section className="section container" style={{ maxWidth: 720 }} aria-live="polite">
      <span className="eyebrow">RESERVATION SUMMARY</span>
      <h1 className="serif">{lookupError.includes('was not found') ? 'Booking Not Found' : 'Reservation Summary'}</h1>
      <div className="card card-body">
        <p><b>Booking ID:</b> {bookingId}</p>
        <p><b>Booking Status:</b> {verificationRequired ? 'Not verified' : lookupError.includes('was not found') ? 'Not found' : lookupError ? 'Unable to verify' : 'Checking status…'}</p>
        {lookupError && <p className="alert alert-error" role="alert">{lookupError}</p>}
        {verificationRequired ? (
          <form onSubmit={(event) => { event.preventDefault(); setVerifiedPhone(phoneInput); }}>
            <p>Enter the mobile number used for this booking to verify its latest status.</p>
            <input className="field" type="tel" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} placeholder="Mobile number used for booking" required />{' '}
            <button className="btn btn-outline btn-sm" type="submit">Verify booking status</button>
          </form>
        ) : lookupError ? <button className="btn btn-outline btn-sm" type="button" onClick={() => setLookupRetry((count) => count + 1)}>Retry booking lookup</button> : <p>Reservation details are being refreshed automatically.</p>}
        <Link className="btn btn-outline btn-sm" to="/booking-status">Track a booking</Link>
      </div>
    </section>
  );

  const isConfirmed = booking.bookingStatus === 'CONFIRMED';
  const isCancelled = ['CANCELLED', 'REJECTED'].includes(booking.bookingStatus);

  return (
    <section className="section container" style={{ maxWidth: 720 }}>
      <span className="eyebrow">RESERVATION SUMMARY</span>
      <h1 className="serif">{isConfirmed ? 'Booking Confirmed!' : isCancelled ? 'Booking Cancelled' : 'Booking Request Submitted'}</h1>

      {!isConfirmed && (
        <div className="alert alert-info">
          {isCancelled
            ? 'This booking is no longer active. Please contact the hotel if you need assistance.'
            : 'Your booking request has been submitted successfully. Your reservation is awaiting confirmation from Sathya Comfort property management. Status refreshes automatically while pending.'}
        </div>
      )}

      <div className="card card-body">
        <p><b>Booking ID:</b> {booking.bookingId}</p>
        <p><b>Booking Status:</b> <span className="badge">{booking.bookingStatus}</span></p>
        {!statusFresh && <p role="status">Latest status could not be verified just now. Showing the last status verified by the server; automatic refresh will continue.</p>}
        {verificationRequired && <form onSubmit={(event) => { event.preventDefault(); setVerifiedPhone(phoneInput); }}>
          <p>Mobile verification is required to refresh this booking.</p>
          <input className="field" type="tel" value={phoneInput} onChange={(event) => setPhoneInput(event.target.value)} placeholder="Mobile number used for booking" required />{' '}
          <button className="btn btn-outline btn-sm" type="submit">Verify booking status</button>
        </form>}
        <hr />
        <p><b>Guest Name:</b> {booking.guestName}</p>
        <p><b>Phone:</b> {booking.phone}</p>
        <p><b>Email:</b> {booking.email}</p>
        <p><b>Room Type & Count:</b> {booking.roomType} × {booking.numberOfRooms} Room(s)</p>
        <p><b>Guests:</b> {booking.adults ?? booking.guests} adult(s), {booking.children || 0} child(ren)</p>
        <p><b>Check-in / Check-out:</b> {booking.checkIn} → {booking.checkOut} ({booking.nights} night(s))</p>
        <hr />
        <p><b>Total Price:</b> {fmtINR(booking.totalAmount)}</p>
        <p><b>Payment:</b> No advance payment required. Pay at the hotel as agreed with management.</p>
        {isConfirmed && confirmationPdfUrl && <a className="btn" href={confirmationPdfUrl} download={`Sathya-Comfort-${booking.bookingId}.pdf`}>Download Booking Confirmation PDF</a>}
        {isConfirmed && pdfError && <div className="alert alert-error" role="alert">{pdfError} <button className="btn btn-outline btn-sm" type="button" onClick={() => setPdfRetry((count) => count + 1)}>Retry PDF generation</button></div>}
      </div>
    </section>
  );
}

export function BookingStatusPage() {
  const [id, setId] = useState('');
  const [phone, setPhone] = useState('');
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState('');
  const [statusFresh, setStatusFresh] = useState(false);
  const [confirmationPdfUrl, setConfirmationPdfUrl] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [pdfRetry, setPdfRetry] = useState(0);

  const lookup = async (e) => {
    e.preventDefault();
    setError('');
    setBooking(null);
    setStatusFresh(false);
    try {
      const { data } = await api.get(`/bookings/${encodeURIComponent(id.trim())}`, {
        headers: { 'Cache-Control': 'no-cache', 'X-Booking-Phone': phone }
      });
      setBooking(data.booking);
      setStatusFresh(true);
    } catch (e) {
      setError(bookingLookupError(e, id.trim()));
    }
  };

  useEffect(() => {
    if (!booking || ['CONFIRMED', 'CANCELLED', 'REJECTED', 'COMPLETED'].includes(booking.bookingStatus)) return undefined;
    let stopped = false;
    let inFlight = false;
    let timer;
    const refresh = async () => {
      if (stopped || document.hidden || inFlight) return;
      inFlight = true;
      try {
        const { data } = await api.get(`/bookings/${encodeURIComponent(booking.bookingId)}`, {
          headers: { 'Cache-Control': 'no-cache', 'X-Booking-Phone': phone }
        });
        if (!stopped && data.booking?.bookingId === booking.bookingId) {
          setBooking(data.booking);
          setStatusFresh(true);
        }
      } catch (refreshError) {
        console.error('Tracked booking refresh failed:', { bookingId: booking.bookingId, status: refreshError.response?.status, message: refreshError.message });
        if (!stopped) setStatusFresh(false);
      } finally {
        inFlight = false;
        if (!stopped && !document.hidden) timer = setTimeout(refresh, 5000);
      }
    };
    const onVisibility = () => {
      clearTimeout(timer);
      if (!document.hidden) refresh();
    };
    timer = setTimeout(refresh, 5000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [booking?.bookingId, booking?.bookingStatus, phone]);

  useEffect(() => {
    if (booking?.bookingStatus !== 'CONFIRMED') return undefined;
    let stopped = false;
    let createdUrl = '';
    setPdfError('');
    api.get(`/bookings/${encodeURIComponent(booking.bookingId)}/confirmation.pdf`, {
      headers: { 'X-Booking-Phone': phone, 'Cache-Control': 'no-cache' },
      responseType: 'blob'
    }).then((response) => {
      if (stopped) return;
      createdUrl = URL.createObjectURL(response.data);
      setConfirmationPdfUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return createdUrl;
      });
    }).catch((pdfFetchError) => {
      console.error('Tracked booking PDF generation failed:', { bookingId: booking.bookingId, status: pdfFetchError.response?.status, message: pdfFetchError.message });
      if (!stopped) setPdfError('PDF generation failed. Please retry.');
    });
    return () => {
      stopped = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [booking?.bookingId, booking?.bookingStatus, phone, pdfRetry]);

  return (
    <section className="section container" style={{ maxWidth: 640 }}>
      <span className="eyebrow">TRACK RESERVATION</span>
      <h1 className="serif">Check Booking Status</h1>
      <form onSubmit={lookup} style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        <input
          className="field"
          style={{ flex: 1, padding: 12, border: '1px solid var(--line)' }}
          placeholder="Enter Booking ID (e.g. SC-20261127-1234)"
          value={id}
          onChange={(e) => setId(e.target.value)}
          required
        />
        <input className="field" style={{ flex: 1, padding: 12, border: '1px solid var(--line)' }} type="tel" placeholder="Mobile number used for booking" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        <button className="btn" type="submit">Check Status</button>
      </form>
      {error && <div className="alert alert-error">{error}</div>}
      {booking && (
        <div className="card card-body">
          <p><b>Booking ID:</b> {booking.bookingId}</p>
          <p><b>Guest:</b> {booking.guestName}</p>
          <p><b>Dates:</b> {booking.checkIn} to {booking.checkOut} ({booking.roomType})</p>
          <p><b>Booking Status:</b> <span className="badge">{booking.bookingStatus}</span></p>
          {!statusFresh && <p role="status">Latest status could not be verified just now. Showing the last status verified by the server.</p>}
            <p><b>Total:</b> {fmtINR(booking.totalAmount)}</p>
          <p>No advance payment is collected online. The booking is subject to admin confirmation.</p>
          {booking.bookingStatus === 'CONFIRMED' && confirmationPdfUrl && <a className="btn" href={confirmationPdfUrl} download={`Sathya-Comfort-${booking.bookingId}.pdf`}>Download Booking Confirmation PDF</a>}
          {booking.bookingStatus === 'CONFIRMED' && pdfError && <div className="alert alert-error" role="alert">{pdfError} <button className="btn btn-outline btn-sm" type="button" onClick={() => setPdfRetry((count) => count + 1)}>Retry PDF generation</button></div>}
        </div>
      )}
    </section>
  );
}


export function GalleryPage() {
  const photos = [
    { src: '/assets/hotel-exterior.jpeg', title: 'A welcoming city address', note: 'Hotel Sathya Comfort · Shivajinagar' },
    { src: '/assets/room-ac.jpeg', title: 'AC Room', note: 'A comfortable space to unwind' },
    { src: '/assets/room-non-ac.jpeg', title: 'Non-AC Room', note: 'A simple, relaxed city stay' }
  ];
  return (
    <section className="section container gallery-page">
      <span className="eyebrow">A CLOSER LOOK</span>
      <h1 className="serif" style={{ fontSize: 42 }}>A glimpse of Sathya Comfort</h1>
      <p style={{ color: 'var(--muted)', maxWidth: 650, lineHeight: 1.8 }}>Explore the hotel and room photographs. Choose the room category that best suits your stay in Bengaluru.</p>
      <div className="gallery-grid">
        {photos.map((photo, index) => (
          <figure className={index === 0 ? 'gallery-feature' : ''} key={photo.src}>
            <img src={photo.src} alt={photo.title} loading="lazy" />
            <figcaption><b>{photo.title}</b><span>{photo.note}</span></figcaption>
          </figure>
        ))}
      </div>
      <Link className="btn" to="/booking">Plan your stay ↗</Link>
    </section>
  );
}

export function LocationPage() {
  return (
    <section className="section container">
      <span className="eyebrow">DIRECTIONS & LANDMARKS</span>
      <h1 className="serif" style={{ fontSize: 38 }}>Location & Nearby Attractions</h1>
      <div className="card-grid">
        <div className="card card-body">
          <h3 className="serif">Hotel Sathya Comfort</h3>
          <p>21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051</p>
          <img
            src="/assets/hotel-exterior.jpeg"
            alt="Hotel Sathya Comfort exterior near Shivajinagar"
            style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 4, marginBottom: 12 }}
          />
          <ul>
            <li><b>Shivajinagar Chowk & Bus Station:</b> ~200 metres</li>
            <li><b>Shivajinagar Metro Station:</b> ~200 metres</li>
            <li><b>Bengaluru Cantonment Railway Station:</b> ~1 km</li>
            <li><b>M.G. Road & Brigade Road:</b> ~1 km</li>
            <li><b>Cubbon Park & M. Chinnaswamy Stadium:</b> ~1.5 km</li>
            <li><b>Lalbagh Botanical Garden:</b> ~4.5 km</li>
          </ul>
          <a
            className="btn"
            target="_blank"
            rel="noreferrer"
            href="https://www.google.com/maps/search/?api=1&query=21%2F1%20Dharmaraja%20Koil%20St%2C%20Bharati%20Nagar%2C%20Shivaji%20Nagar%2C%20Bengaluru%20560051"
          >
            Open in Google Maps ↗
          </a>
        </div>
        <div className="card" style={{ minHeight: 420 }}>
          <iframe
            title="Hotel Sathya Comfort Map"
            style={{ width: '100%', height: '100%', minHeight: 420, border: 0 }}
            loading="lazy"
            src="https://www.google.com/maps?q=21%2F1%20Dharmaraja%20Koil%20St%2C%20Bharati%20Nagar%2C%20Shivaji%20Nagar%2C%20Bengaluru%20560051&output=embed"
          />
        </div>
      </div>
    </section>
  );
}

export function ContactPage() {
  return (
    <section className="section container" style={{ maxWidth: 720 }}>
      <span className="eyebrow">GET IN TOUCH</span>
      <h1 className="serif">Contact Hotel Sathya Comfort</h1>
      <div className="card card-body">
        <p><b>Address:</b> 21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051</p>
        <p><b>Phone / Front Desk:</b> <a href="tel:+917022637171">7022637171</a></p>
        <p><b>Email:</b> <a href="mailto:sathyacomfort@gmail.com">sathyacomfort@gmail.com</a></p>
        <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
          <a className="btn" href="tel:+917022637171">Call 7022637171</a>
          <a className="btn btn-outline" href="mailto:sathyacomfort@gmail.com">Email Hotel</a>
          <a className="btn btn-outline" href="https://wa.me/917022637171" target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </div>
    </section>
  );
}

export function PrivacyPolicyPage() {
  return (
    <section className="section container" style={{ maxWidth: 820 }}>
      <span className="eyebrow">LEGAL</span>
      <h1 className="serif">Privacy Policy</h1>
      <p style={{ lineHeight: 1.8, color: 'var(--muted)' }}>
        Hotel Sathya Comfort collects guest name, phone number, email address, and stay dates solely to process room
        reservations and provide check-in assistance. Customer personal details are never sold
        or publicly exposed.
      </p>
    </section>
  );
}

export function TermsPage() {
  return (
    <section className="section container" style={{ maxWidth: 820 }}>
      <span className="eyebrow">LEGAL</span>
      <h1 className="serif">Terms & Conditions</h1>
      <ul style={{ lineHeight: 1.9, color: 'var(--muted)' }}>
        <li>Standard check-in time is 12:00 PM and check-out time is 11:00 AM.</li>
        <li>Valid government-issued photo ID is mandatory for all guests at check-in.</li>
        <li>Base room tariff covers 2 guests; additional guests are charged ₹300 per night.</li>
        <li>No advance payment is required to submit a booking request. All requests remain pending until confirmed by hotel management.</li>
        <li>Pending requests may expire after the configured temporary room-hold period if not reviewed.</li>
      </ul>
    </section>
  );
}
