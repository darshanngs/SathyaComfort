const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const adminLoginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many login attempts. Please try again later.' } });
const { protectAdmin } = require('../middleware/authMiddleware');
const roomCtrl = require('../controllers/roomController');
const bookingCtrl = require('../controllers/bookingController');
const adminCtrl = require('../controllers/adminController');
const realtime = require('../services/realtimeService');

router.get('/rooms', roomCtrl.getRooms);
router.get('/rooms/availability', roomCtrl.checkAvailability);
router.get('/rooms/rates', roomCtrl.getDateRates);
router.get('/events/inventory', realtime.publicEvents);
router.get('/settings/public', adminCtrl.getSettings);

router.post('/bookings', bookingCtrl.createBooking);
router.get('/bookings/:id/events', bookingCtrl.bookingStatusEvents);
router.get('/bookings/:id/confirmation.pdf', bookingCtrl.downloadConfirmationPdf);
router.get('/bookings/:id', bookingCtrl.getBookingById);


router.post('/admin/login', adminLoginLimiter, adminCtrl.login);

router.get('/admin/events', protectAdmin, realtime.adminEvents);
router.get('/admin/dashboard', protectAdmin, adminCtrl.getDashboardStats);
router.get('/admin/revenue', protectAdmin, adminCtrl.getRevenue);
router.get('/admin/inventory', protectAdmin, adminCtrl.getInventoryRange);
router.put('/admin/inventory', protectAdmin, adminCtrl.updateDateInventoryAndRates);
router.put('/admin/rates', protectAdmin, adminCtrl.updateDateInventoryAndRates);
router.get('/admin/rooms', protectAdmin, adminCtrl.getAllRooms);
router.put('/admin/rooms', protectAdmin, adminCtrl.updateBaseRoom);
router.get('/admin/bookings', protectAdmin, adminCtrl.getAllBookings);
router.delete('/admin/bookings/:id', protectAdmin, adminCtrl.deleteBooking);
router.put('/admin/bookings/:id/confirm', protectAdmin, bookingCtrl.confirmBooking);
router.put('/admin/bookings/:id/reject', protectAdmin, bookingCtrl.rejectOrCancelBooking('REJECTED'));
router.put('/admin/bookings/:id/cancel', protectAdmin, bookingCtrl.rejectOrCancelBooking('CANCELLED'));
router.put('/admin/bookings/:id/modify', protectAdmin, bookingCtrl.modifyBooking);
router.get('/admin/guests', protectAdmin, adminCtrl.getGuests);
router.get('/admin/settings', protectAdmin, adminCtrl.getSettings);
router.put('/admin/settings', protectAdmin, adminCtrl.updateSettings);

module.exports = router;
