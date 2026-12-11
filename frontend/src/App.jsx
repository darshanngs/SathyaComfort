import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import {
  HomePage,
  AboutPage,
  RoomsPage,
  RoomDetailsPage,
  AvailabilityPage,
  BookingPage,
  ConfirmationPage,
  BookingStatusPage,
  LocationPage,
  ContactPage,
  GalleryPage,
  PrivacyPolicyPage,
  TermsPage
} from './pages/CustomerPages';
import { AdminLogin, AdminDashboard } from './admin/AdminPages';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/*" element={<AdminDashboard />} />
          <Route
            path="*"
            element={
              <Layout>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/rooms" element={<RoomsPage />} />
                  <Route path="/rooms/:type" element={<RoomDetailsPage />} />
                  <Route path="/availability" element={<AvailabilityPage />} />
                  <Route path="/booking" element={<BookingPage />} />
                  <Route path="/confirmation/:bookingId" element={<ConfirmationPage />} />
                  <Route path="/booking-status" element={<BookingStatusPage />} />
                  <Route path="/location" element={<LocationPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="*" element={<section className="section container"><h1 className="serif">Page not found</h1><p>This page may have moved or the address may be incorrect.</p><Link to="/">Return to the home page</Link></section>} />
                </Routes>
              </Layout>
            }
          />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
