require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('../config/db');
const Admin = require('../models/Admin');
const Room = require('../models/Room');
const HotelSettings = require('../models/HotelSettings');
const { ensureDailyInventory } = require('../services/inventoryService');

async function seed() {
  await connectDB();

  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12 || process.env.ADMIN_PASSWORD.startsWith('REPLACE_WITH_')) {
    throw new Error('Set ADMIN_PASSWORD in backend/.env (minimum 12 characters) before running the seed script.');
  }
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
  await Admin.findOneAndUpdate(
    { username: process.env.ADMIN_USERNAME || 'admin' },
    {
      name: 'Sathya Comfort Admin',
      username: process.env.ADMIN_USERNAME || 'admin',
      email: process.env.ADMIN_EMAIL || 'sathyacomfort@gmail.com',
      passwordHash,
      role: 'SUPER_ADMIN',
      active: true
    },
    { upsert: true }
  );

  await Room.findOneAndUpdate(
    { roomType: 'AC' },
    {
      roomType: 'AC',
      displayName: 'AC Room',
      totalRooms: 4,
      basePrice: 4000,
      baseOccupancy: 2,
      maxOccupancy: 4,
      extraGuestCharge: 300,
      amenities: ['Split Air Conditioning', 'Free Wi-Fi', '24/7 Hot Water', 'LED TV', 'Work Desk', 'Room Service'],
      images: ['/assets/room-ac.jpeg', '/assets/hotel-exterior.jpeg'],
      description: 'Air-conditioned room near Shivajinagar Chowk. Base rate covers 2 guests; ₹300/night per extra guest.',
      active: true
    },
    { upsert: true }
  );

  await Room.findOneAndUpdate(
    { roomType: 'NON_AC' },
    {
      roomType: 'NON_AC',
      displayName: 'Non-AC Room',
      totalRooms: 0,
      basePrice: 1500,
      baseOccupancy: 2,
      maxOccupancy: 4,
      extraGuestCharge: 300,
      amenities: ['Ceiling Fan & Ventilation', 'Free Wi-Fi', '24/7 Hot Water', 'LED TV', 'Room Service'],
      images: ['/assets/room-non-ac.jpeg', '/assets/hotel-exterior.jpeg'],
      description: 'Comfortable well-ventilated Non-AC room. Base rate covers 2 guests; ₹300/night per extra guest.',
      active: true
    },
    { upsert: true }
  );

  await HotelSettings.findOneAndUpdate({ singletonKey: 'PRIMARY' }, {}, { upsert: true });

  const today = new Date();
  for (let i = 0; i < 60; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    await ensureDailyInventory(iso, 'AC');
    await ensureDailyInventory(iso, 'NON_AC');
  }

  console.log('Seed completed successfully.');
  process.exit(0);
}

seed();
