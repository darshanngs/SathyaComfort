import { Link, NavLink } from 'react-router-dom';

export default function Layout({ children }) {
  return (
    <div>
      <header className="topbar">
        <Link className="brand" to="/">
          <span className="brand-mark">SC</span>
          <span>
            <b>HOTEL SATHYA COMFORT</b>
            <small>SHIVAJINAGAR CHOWK · BENGALURU</small>
          </span>
        </Link>
        <nav className="nav-links">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/about">About</NavLink>
          <NavLink to="/rooms">Rooms</NavLink>
          <NavLink to="/gallery">Gallery</NavLink>
          <NavLink to="/availability">Availability</NavLink>
          <NavLink to="/booking-status">My Bookings</NavLink>
          <NavLink to="/location">Location</NavLink>
          <NavLink to="/contact">Contact</NavLink>
          <a href="https://wa.me/917022637171" target="_blank" rel="noreferrer">WhatsApp</a>
          <a href="tel:+917022637171">Call: 7022637171</a>
          <Link className="btn btn-sm" to="/booking">Book Now</Link>
        </nav>
      </header>

      <main>{children}</main>

      <footer className="footer">
        <div className="footer-grid">
          <div>
            <div className="brand">
              <span className="brand-mark">SC</span>
              <span>
                <b>HOTEL SATHYA COMFORT</b>
                <small>YOUR COMFORT, OUR PRIORITY</small>
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 14, lineHeight: 1.7 }}>
              21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051
            </p>
            <p style={{ fontSize: 13 }}>
              Phone: <a href="tel:+917022637171"><b>7022637171</b></a> · Email:{' '}
              <a href="mailto:sathyacomfort@gmail.com"><b>sathyacomfort@gmail.com</b></a>
            </p>
          </div>
          <div>
            <h4 className="serif">Quick Links</h4>
            <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
              <Link to="/rooms">AC & Non-AC Rooms</Link>
              <Link to="/gallery">Hotel Gallery</Link>
              <Link to="/availability">Check Date-wise Availability</Link>
              <Link to="/booking">Online Room Reservation</Link>
              <Link to="/booking-status">Track Booking Status</Link>
              <Link to="/location">Directions & Nearby Attractions</Link>
            </div>
          </div>
          <div>
            <h4 className="serif">Policies & Admin</h4>
            <div style={{ display: 'grid', gap: 8, fontSize: 13 }}>
              <Link to="/privacy-policy">Privacy Policy</Link>
              <Link to="/terms">Terms & Conditions</Link>
              <Link to="/admin/login">Property Management Login</Link>
            </div>
          </div>
        </div>
        <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--muted)', marginTop: 28 }}>
          © {new Date().getFullYear()} Hotel Sathya Comfort, Bengaluru. All rights reserved.
        </p>
      </footer>
    </div>
  );
}
