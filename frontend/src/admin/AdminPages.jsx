import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import api, { API_BASE_URL } from '../services/api';
import { connectEventStream } from '../services/eventStream';
import { useAuth } from '../context/AuthContext';

const todayISO = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};
const fmtINR = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export function AdminLogin() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  if (isAuthenticated) return <Navigate to="/admin" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await login(username, password);
      navigate('/admin');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f6f3', padding: 20 }}>
      <form className="card card-body" style={{ width: 'min(420px, 100%)' }} onSubmit={handleSubmit}>
        <span className="brand-mark" style={{ marginBottom: 10 }}>SC</span>
        <span className="eyebrow">HOTEL SATHYA COMFORT</span>
        <h1 className="serif" style={{ margin: '8px 0' }}>Admin Dashboard Sign In</h1>
        {error && <div className="alert alert-error">{error}</div>}
        <label className="field">
          Username or Email
          <input value={username} onChange={(e) => setUsername(e.target.value)} required />
        </label>
        <label className="field" style={{ marginTop: 12 }}>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        <button className="btn" style={{ width: '100%', marginTop: 16 }} type="submit">
          Sign In
        </button>
      </form>
    </div>
  );
}

export function AdminDashboard() {
  const { isAuthenticated, admin, logout, token } = useAuth();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [guests, setGuests] = useState([]);
  const [settings, setSettings] = useState(null);
  const [fromDate, setFromDate] = useState(todayISO(0));
  const [toDate, setToDate] = useState(todayISO(14));
  const [dateRows, setDateRows] = useState([]);
  const [msg, setMsg] = useState('');
  const [msgIsError, setMsgIsError] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);

  const loadAll = async () => {
    const [st, rm, bk, gs, cfg] = await Promise.all([
      api.get('/admin/dashboard'),
      api.get('/admin/rooms'),
      api.get('/admin/bookings'),
      api.get('/admin/guests'),
      api.get('/admin/settings')
    ]);
    setStats(st.data);
    setRooms(rm.data.rooms || []);
    const nextBookings = bk.data.bookings || [];
    setBookings(nextBookings);
    setSelectedBooking((current) => current
      ? nextBookings.find((booking) => booking.bookingId === current.bookingId) || null
      : null);
    setGuests(gs.data.guests || []);
    setSettings(cfg.data.settings);
  };

  const loadDateInventory = async () => {
    const { data } = await api.get('/admin/inventory', { params: { from: fromDate, to: toDate } });
    setDateRows(data.dates || []);
  };

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    loadAll().catch((err) => { setMsg(err.response?.data?.message || 'Could not load admin dashboard data.'); setMsgIsError(true); });
    loadDateInventory().catch((err) => { setMsg(err.response?.data?.message || 'Could not load date-wise availability.'); setMsgIsError(true); });
    return undefined;
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let refreshTimer;
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => {
        Promise.all([loadAll(), loadDateInventory()]).catch(() => {});
      }, 150);
    };
    const stopStream = connectEventStream({
      url: `${API_BASE_URL}/admin/events`,
      token,
      onConnectionChange: (connected) => { if (connected) scheduleRefresh(); },
      onEvent: (event) => {
        if (!event.startsWith('booking:') && !['inventory:updated', 'rates:updated'].includes(event)) return;
        scheduleRefresh();
      }
    });
    return () => {
      clearTimeout(refreshTimer);
      stopStream();
    };
  }, [isAuthenticated, token, fromDate, toDate]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let stopped = false;
    let requestInFlight = false;
    let timer;
    const refresh = async () => {
      if (stopped || document.hidden || requestInFlight) return;
      requestInFlight = true;
      try { await Promise.all([loadAll(), loadDateInventory()]); } catch {}
      finally {
        requestInFlight = false;
        if (!stopped && !document.hidden) timer = setTimeout(refresh, 5000);
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearTimeout(timer);
      else {
        clearTimeout(timer);
        refresh();
      }
    };
    timer = setTimeout(refresh, 5000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAuthenticated, fromDate, toDate]);

  const updateDateField = (idx, field, val) => {
    setDateRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: Number(val) } : row)));
  };

  const saveDateRow = async (row) => {
    try {
      await api.put('/admin/inventory', row);
      setMsg(`Saved date-wise rates and availability for ${row.date}`);
      setMsgIsError(false);
      await Promise.all([loadDateInventory(), loadAll()]);
    } catch (err) {
      setMsg(err.response?.data?.message || 'Could not save date-wise availability.');
      setMsgIsError(true);
    }
  };

  const handleBookingAction = async (bookingId, action) => {
    try {
      const { data } = await api.put(`/admin/bookings/${bookingId}/${action}`);
      if (action === 'confirm' && data.confirmationPdfGenerated === false) {
        setMsg(data.confirmationPdfError || `Booking ${bookingId} is confirmed, but PDF generation failed. Retry PDF generation.`);
        setMsgIsError(true);
      } else {
        setMsg(action === 'confirm'
          ? `Booking ${bookingId} confirmed. Confirmation PDF generated.`
          : `Booking ${bookingId} updated (${action}).`);
        setMsgIsError(false);
      }
      await Promise.all([loadAll(), loadDateInventory()]);
    } catch (err) {
      setMsg(err.response?.data?.message || `Could not ${action} booking ${bookingId}.`);
      setMsgIsError(true);
    }
  };

  const deleteBooking = async (booking) => {
    const confirmed = window.confirm(`Delete booking ${booking.bookingId}? This removes only the booking record. Guest records will be kept.`);
    if (!confirmed) return;
    try {
      await api.delete(`/admin/bookings/${booking.bookingId}`);
      if (selectedBooking?.bookingId === booking.bookingId) setSelectedBooking(null);
      setMsg(`Booking ${booking.bookingId} deleted.`);
      setMsgIsError(false);
      await loadAll();
    } catch (err) {
      setMsg(err.response?.data?.message || `Could not delete booking ${booking.bookingId}.`);
      setMsgIsError(true);
    }
  };

  const modifyBooking = async (booking) => {
    const checkIn = window.prompt('Check-in date (YYYY-MM-DD)', booking.checkIn);
    if (!checkIn) return;
    const checkOut = window.prompt('Check-out date (YYYY-MM-DD)', booking.checkOut);
    if (!checkOut) return;
    const numberOfRooms = Number(window.prompt('Number of rooms', booking.numberOfRooms));
    if (!numberOfRooms) return;
    try {
      await api.put(`/admin/bookings/${booking.bookingId}/modify`, { checkIn, checkOut, roomType: booking.roomType, numberOfRooms });
      setMsg(`Booking ${booking.bookingId} modified.`);
      setMsgIsError(false);
      await Promise.all([loadAll(), loadDateInventory()]);
    } catch (err) {
      setMsg(err.response?.data?.message || `Could not modify booking ${booking.bookingId}.`);
      setMsgIsError(true);
    }
  };

  const saveBaseRoom = async (room) => {
    await api.put('/admin/rooms', {
      roomType: room.roomType,
      extraGuestCharge: Number(room.extraGuestCharge),
      active: Boolean(room.active)
    });
    setMsg(`Updated room settings for ${room.displayName}`);
    setMsgIsError(false);
    await loadAll();
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    await api.put('/admin/settings', settings);
    setMsg('Hotel settings saved.');
    setMsgIsError(false);
  };

  const sections = [
    ['overview', '1. Dashboard Overview'],
    ['rooms', '2. Room Management'],
    ['datewise', '3 & 4. Date-wise Room Availability'],
    ['all_bookings', '5. All Bookings'],
    ['pending_bookings', '6. Pending Bookings'],
    ['confirmed_bookings', '7. Confirmed Bookings'],
    ['cancelled_bookings', '8. Cancelled / Rejected'],
    ['payments', '9. Payment Policy'],
    ['guests', '10. Guest Details'],
    ['history', '11. Booking History'],
    ['settings', '12. Hotel Settings'],
    ['profile', '13. Admin Profile']
  ];

  const filteredBookings = bookings.filter((b) => {
    if (tab === 'pending_bookings') return ['PENDING', 'PENDING_CONFIRMATION'].includes(b.bookingStatus);
    if (tab === 'confirmed_bookings') return b.bookingStatus === 'CONFIRMED';
    if (tab === 'cancelled_bookings') return ['CANCELLED', 'REJECTED'].includes(b.bookingStatus);
    return true;
  });

  if (!isAuthenticated) return <Navigate to="/admin/login" replace />;

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <div style={{ paddingBottom: 14, borderBottom: '1px solid rgba(255,255,255,0.15)', marginBottom: 8 }}>
          <b>SATHYA COMFORT</b>
          <div style={{ fontSize: 11, color: '#d9bd8e' }}>Property Management</div>
        </div>
        {sections.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
        <button onClick={logout} style={{ marginTop: 18, color: '#fca5a5' }}>Logout</button>
      </aside>

      <main className="admin-main">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h1 className="serif" style={{ margin: 0 }}>Admin Control Panel</h1>
          <a className="btn btn-outline btn-sm" href="/" target="_blank" rel="noreferrer">View Public Website ↗</a>
        </div>
        {msg && <div className={msgIsError ? 'alert alert-error' : 'alert alert-success'}>{msg}</div>}

        {tab === 'overview' && stats && (
          <>
            <div className="stat-grid">
              <div className="stat-card"><span>Total Rooms</span><b>{stats.totalRooms}</b></div>
              <div className="stat-card"><span>AC Room Inventory</span><b>{stats.acRoomsTotal}</b></div>
              <div className="stat-card"><span>Non-AC Inventory</span><b>{stats.nonAcRoomsTotal}</b></div>
              <div className="stat-card"><span>Available Today</span><b>{stats.availableRoomsToday}</b></div>
              <div className="stat-card"><span>Occupied Today</span><b>{stats.occupiedRoomsToday}</b></div>
              <div className="stat-card"><span>Total Bookings</span><b>{stats.totalBookings}</b></div>
              <div className="stat-card"><span>Confirmed Bookings</span><b>{stats.confirmedBookings}</b></div>
              <div className="stat-card"><span>Pending Bookings</span><b>{stats.pendingBookings}</b></div>
              <div className="stat-card"><span>Today's Check-ins</span><b>{stats.todayCheckIns}</b></div>
              <div className="stat-card"><span>Today's Check-outs</span><b>{stats.todayCheckOuts}</b></div>
              <div className="stat-card"><span>Confirmed Booking Value</span><b>{fmtINR(stats.totalRevenue)}</b></div>
            </div>
          </>
        )}

        {tab === 'rooms' && (
          <div className="card card-body">
            <h2 className="serif">Room Management</h2>
            {rooms.map((r, idx) => (
              <div key={r.roomType} style={{ display: 'grid', gridTemplateColumns: '1.1fr repeat(2,minmax(150px,1fr)) auto', gap: 12, alignItems: 'end', padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
                <div><b>{r.displayName}</b><div style={{ fontSize: 12, color: 'var(--muted)' }}>Code: {r.roomType}</div></div>
                <label className="field">Extra guest / night (₹)<input type="number" min="0" value={r.extraGuestCharge} onChange={(e) => setRooms((p) => p.map((x, i) => i === idx ? { ...x, extraGuestCharge: e.target.value } : x))} /></label>
                <label className="field">Room category<select value={r.active ? 'active' : 'inactive'} onChange={(e) => setRooms((p) => p.map((x, i) => i === idx ? { ...x, active: e.target.value === 'active' } : x))}><option value="active">Enabled</option><option value="inactive">Disabled</option></select></label>
                <button className="btn" onClick={() => saveBaseRoom(r)}>Save Room</button>
              </div>
            ))}
          </div>
        )}

        {tab === 'datewise' && (
          <div className="card card-body">
            <h2 className="serif">Date-wise Room Availability</h2>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end', marginBottom: 16 }}>
              <label className="field">From<input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} /></label>
              <label className="field">To<input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
              <button className="btn" onClick={loadDateInventory}>Load Dates</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
<tr>
<th>Date</th>
<th>AC Rate (&#8377;)</th>
<th>AC Availability</th>
<th>Non-AC Rate (&#8377;)</th>
<th>Non-AC Availability</th>
<th>Save Date</th>
</tr>
</thead>
                <tbody>
{dateRows.map((row, idx) => (
<tr key={row.date}>
<td><b>{row.date}</b></td>
<td><input style={{ width: 90 }} type="number" min="0" value={row.acRate} onChange={(e) => updateDateField(idx, 'acRate', e.target.value)} /></td>
<td><input style={{ width: 90 }} type="number" min="0" step="1" value={row.acAvailable} onChange={(e) => updateDateField(idx, 'acAvailable', e.target.value)} /></td>
<td><input style={{ width: 90 }} type="number" min="0" value={row.nonAcRate} onChange={(e) => updateDateField(idx, 'nonAcRate', e.target.value)} /></td>
<td><input style={{ width: 90 }} type="number" min="0" step="1" value={row.nonAcAvailable} onChange={(e) => updateDateField(idx, 'nonAcAvailable', e.target.value)} /></td>
<td><button className="btn btn-sm" onClick={() => saveDateRow(row)}>Save Date</button></td>
</tr>
))}
</tbody>
              </table>
            </div>
          </div>
        )}

        {['all_bookings', 'pending_bookings', 'confirmed_bookings', 'cancelled_bookings', 'history'].includes(tab) && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Guest</th>
                  <th>Room & Dates</th>
                  <th>Guests</th>
                  <th>Booking Amount</th>
                  <th>Booking Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBookings.map((b) => (
                  <tr key={b.bookingId}>
                    <td><b>{b.bookingId}</b></td>
                    <td>{b.guestName}<div style={{ fontSize: 11, color: 'var(--muted)' }}>{b.phone} · {b.email}</div></td>
                    <td>{b.roomType} × {b.numberOfRooms}<div style={{ fontSize: 11 }}>{b.checkIn} → {b.checkOut}</div></td>
                    <td>{b.adults == null && b.children == null ? 'Not recorded' : <><b>{b.adults ?? 'Not recorded'} Adults</b><div>{b.children ?? 'Not recorded'} Children</div><small>{b.adults != null || b.children != null ? `${Number(b.adults || 0) + Number(b.children || 0)} total persons · ${b.numberOfRooms} room(s)` : ''}</small></>}</td>
                    <td>Total: {fmtINR(b.totalAmount)}<div style={{ fontSize: 11 }}>No advance payment</div></td>
                    <td><span className="badge">{b.bookingStatus}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="btn btn-outline btn-sm" onClick={() => setSelectedBooking(selectedBooking?.bookingId === b.bookingId ? null : b)}>Details</button>
                      {['PENDING', 'CONFIRMED'].includes(b.bookingStatus) && <button className="btn btn-outline btn-sm" onClick={() => modifyBooking(b)}>Modify</button>}
                      {b.bookingStatus !== 'CONFIRMED' && !['CANCELLED', 'REJECTED'].includes(b.bookingStatus) && (
                        <button className="btn btn-sm" onClick={() => handleBookingAction(b.bookingId, 'confirm')}>Confirm Booking</button>
                      )}
                      {b.bookingStatus === 'CONFIRMED' && b.confirmationPdfStatus !== 'GENERATED' && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleBookingAction(b.bookingId, 'confirm')}>
                          {b.confirmationPdfStatus === 'FAILED' ? 'Retry PDF generation' : 'Generate confirmation PDF'}
                        </button>
                      )}
                      {['PENDING', 'PENDING_CONFIRMATION'].includes(b.bookingStatus) && (
                        <button className="btn btn-danger btn-sm" onClick={() => handleBookingAction(b.bookingId, 'reject')}>Reject</button>
                      )}
                      {!['CANCELLED', 'REJECTED'].includes(b.bookingStatus) && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleBookingAction(b.bookingId, 'cancel')}>Cancel</button>
                      )}
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => deleteBooking(b)}
                        disabled={!['CANCELLED', 'REJECTED'].includes(b.bookingStatus)}
                        title={['CANCELLED', 'REJECTED'].includes(b.bookingStatus) ? 'Delete this booking record' : 'Only cancelled or rejected bookings can be deleted'}
                      >Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selectedBooking && ['all_bookings', 'pending_bookings', 'confirmed_bookings', 'cancelled_bookings', 'history'].includes(tab) && (
          <div className="card card-body" style={{ marginTop: 16 }}>
            <h2 className="serif">Booking details · {selectedBooking.bookingId}</h2>
            <p><b>Customer:</b> {selectedBooking.guestName} · {selectedBooking.phone} · {selectedBooking.email}</p>
            <p><b>Guests:</b> Adults {selectedBooking.adults ?? 'Not recorded'} · Children {selectedBooking.children ?? 'Not recorded'} · Total {selectedBooking.adults == null && selectedBooking.children == null ? 'Not recorded' : Number(selectedBooking.adults || 0) + Number(selectedBooking.children || 0)}</p>
            <p><b>Stay:</b> {selectedBooking.roomType} × {selectedBooking.numberOfRooms} · {selectedBooking.checkIn} to {selectedBooking.checkOut} · {selectedBooking.nights} night(s)</p>
            <p><b>Pricing:</b> Room subtotal {fmtINR(selectedBooking.subTotal)} · GST {fmtINR(selectedBooking.gstAmount)} · Total {fmtINR(selectedBooking.totalAmount)} · Status {selectedBooking.bookingStatus}</p>
            {selectedBooking.specialRequests && <p><b>Special requests:</b> {selectedBooking.specialRequests}</p>}
            <button className="btn btn-outline btn-sm" onClick={() => setSelectedBooking(null)}>Close details</button>
          </div>
        )}

        {tab === 'payments' && (
          <div className="card card-body" style={{ maxWidth: 760 }}>
            <h2 className="serif">No Online Advance Payment</h2>
            <p>Customers do not pay online when they submit a booking request. Requests remain pending until hotel management confirms them.</p>
            <p>Collect the applicable amount directly at the property according to the confirmed reservation and your hotel policy.</p>
            <p><b>Reminder:</b> Confirmed booking value in the overview is the reservation value, not money already collected.</p>
          </div>
        )}

        {tab === 'guests' && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Guest Name</th><th>Phone</th><th>Email</th><th>City</th><th>Total Bookings</th><th>Last Booking</th></tr></thead>
              <tbody>
                {guests.map((g) => (
                  <tr key={g._id}>
                    <td><b>{g.name}</b></td>
                    <td>{g.phone}</td>
                    <td>{g.email}</td>
                    <td>{g.city || '—'}</td>
                    <td>{g.totalBookings}</td>
                    <td>{g.lastBookingId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'settings' && settings && (
          <form className="card card-body" style={{ maxWidth: 620, display: 'grid', gap: 12 }} onSubmit={saveSettings}>
            <h2 className="serif">Hotel Settings</h2>
            <label className="field">Hotel Name<input value={settings.hotelName} onChange={(e) => setSettings({ ...settings, hotelName: e.target.value })} /></label>
            <label className="field">Phone<input value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} /></label>
            <label className="field">Email<input value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} /></label>
            <label className="field">Address<textarea rows="2" value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} /></label>
            <label className="field">Check-in Time<input value={settings.checkInTime || ''} onChange={(e) => setSettings({ ...settings, checkInTime: e.target.value })} /></label>
            <label className="field">Check-out Time<input value={settings.checkOutTime || ''} onChange={(e) => setSettings({ ...settings, checkOutTime: e.target.value })} /></label>
            <label className="field">Facilities (comma-separated)<textarea rows="3" value={(settings.facilities || []).join(', ')} onChange={(e) => setSettings({ ...settings, facilities: e.target.value.split(',').map((item) => item.trim()).filter(Boolean) })} /></label>
            <label className="field">GST (%)<input type="number" min="0" max="100" step="0.01" value={settings.gstPercent} onChange={(e) => setSettings({ ...settings, gstPercent: Number(e.target.value) })} /></label>
            <button className="btn" type="submit">Save Hotel Settings</button>
          </form>
        )}

        {tab === 'profile' && admin && (
          <div className="card card-body" style={{ maxWidth: 480 }}>
            <h2 className="serif">Admin Profile</h2>
            <p><b>Name:</b> {admin.name}</p>
            <p><b>Username:</b> {admin.username}</p>
            <p><b>Email:</b> {admin.email}</p>
            <p><b>Role:</b> {admin.role}</p>
          </div>
        )}
      </main>
    </div>
  );
}
