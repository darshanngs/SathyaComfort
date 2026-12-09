# Hotel Sathya Comfort — Hotel Booking & Admin System

A full-stack React, Node.js, Express and MongoDB application for Hotel Sathya Comfort in Shivajinagar, Bengaluru. Customers can request AC or Non-AC rooms without paying an advance online. Hotel management reviews and confirms each request in the protected admin dashboard.

## Hotel details
- **Hotel:** Hotel Sathya Comfort
- **Tagline:** Your Comfort, Our Priority
- **Address:** 21/1, Dharmaraja Koil St, Bharati Nagar, Shivaji Nagar, Bengaluru, Karnataka 560051
- **Phone:** 7022637171
- **Email:** sathyacomfort@gmail.com

## Features
- Responsive customer website with hotel and room photography.
- AC and Non-AC room categories with live rates.
- Date-wise room rates and inventory management.
- Booking requests with guest details and child ages.
- Base occupancy of 2 guests per room; children under 7 are included, and additional chargeable guests aged 7+ are ₹300 per person per night.
- 5% default GST, configurable in Admin Settings.
- No online advance payment. Booking requests remain pending until admin confirmation.
- Inventory holds, expiry processing, and atomic room allocation using MongoDB transactions.
- Admin login with JWT and bcrypt password hashing.
- Public availability and rate changes stream to open booking pages; disconnected clients refresh through polling.
- Admin booking and inventory changes use a JWT-protected event stream, with polling fallback. Events contain booking IDs and statuses only; customer details stay behind the existing admin APIs.

## Project structure
```text
SathyaComfort/
├── frontend/             # React + Vite customer website and admin UI
│   ├── public/assets/    # Supplied hotel and room photographs
│   └── src/
└── backend/              # Express REST API and Mongoose models
    ├── config/
    ├── controllers/
    ├── middleware/
    ├── models/
    ├── routes/
    ├── scripts/
    └── services/
```

## Requirements
- Node.js 18 or newer and npm
- MongoDB Atlas (recommended) or a MongoDB replica set; transactions require a replica set

## Configure the backend
1. Open a terminal in `backend/`.
2. Configure `MONGODB_URI` and a strong `JWT_SECRET` in `backend/.env`.
3. Keep existing admin credentials and other database settings unchanged.
4. Set `CLIENT_URL` to your frontend URL if it needs changing.

```bash
cd backend
npm install
npm run dev
```

Do not run `npm run seed` against an existing live database. It is only for a fresh development database. This application does not require a seed or database reset; it preserves existing MongoDB configuration, admin credentials, and records. Booking operations do not depend on external messaging credentials.

API health check: `http://localhost:5000/api/health`

### Windows PowerShell startup

Use one backend terminal and one frontend terminal. In the backend terminal:

```powershell
Set-Location "C:\path\to\SathyaComfort\backend"
npm.cmd run dev
```

In a second terminal:

```powershell
Set-Location "C:\path\to\SathyaComfort\frontend"
npm.cmd run dev
```

If startup reports `EADDRINUSE`, identify the listener before stopping anything:

```powershell
Get-NetTCPConnection -LocalPort 5000 -State Listen | Select-Object LocalAddress, LocalPort, OwningProcess
Get-Process -Id <OwningProcess>
```

Close the duplicate Sathya Comfort terminal or stop that verified process with `Stop-Process -Id <OwningProcess>`. Do not stop an unknown process. Nodemon runs the single `server.js` entry point and replaces its child when watched source changes.

## Configure the frontend
1. Open a second terminal in `frontend/`.
2. If `frontend/.env` does not exist, copy `.env.example` to create it. Preserve an existing `.env` and set `VITE_API_BASE_URL=http://localhost:5000/api` there for local development if needed.

```bash
cd frontend
npm install
npm run dev
```

- Customer website: `http://localhost:5173`
- Admin login: `http://localhost:5173/admin/login`

## Booking workflow
1. Customer chooses dates, room type, room quantity, adults and child ages.
2. Backend calculates date-wise room charges, extra guest charges and GST.
3. Backend atomically places a temporary inventory hold and stores a `PENDING` request.
4. Admin confirms or rejects the request.
5. Confirmation is visible using the booking reference. Rejected, cancelled or expired requests release inventory.

Booking submission includes an idempotency token. If the browser loses the response and retries the same unchanged form, the API returns the original booking instead of reserving rooms again. Keep the customer confirmation page open to see pending status refresh every ten seconds; polling ends when the booking is confirmed, cancelled, rejected or completed.

No payment gateway is included or required. Customers pay at the property according to the arrangements confirmed by hotel management.

## Deployment preparation
- **Database:** MongoDB Atlas. Reservation and status/inventory changes use transactions, so the cluster must support replica set transactions.
- **Backend:** Render; root directory `backend`, build command `npm install`, start command `npm start`. Configure all backend environment variables in Render.
- **Frontend:** Vercel; root directory `frontend`, build command `npm run build`, output directory `dist`. Set `VITE_API_BASE_URL` to the deployed backend API URL.
- Configure the backend CORS `CLIENT_URL` to the exact deployed frontend origin.
- Add a custom domain only after both deployments and booking flows have been tested.

## Production checklist
- Confirm room inventory and tariffs with the hotel owner.
- Create a strong, unique admin password and JWT secret.
- Restrict MongoDB network access to required hosts where practical.
- Test overlapping and simultaneous booking requests, date-wise rate changes, expiry, rejection and cancellation.
- Test mobile layout and accessibility.
- Never commit `.env` files or production secrets.

This project is deployment-ready in structure, but it is not live until the owner configures hosting, database credentials, domain and production environment variables and completes live verification.

## Local API and production setup

The backend is an API service. `GET /` returns a small service descriptor, and `GET /api/health` returns API and MongoDB status. The customer website is served by Vite locally and by the frontend host in production.

For local development, run `npm run dev` in `backend/` and `npm run dev` in `frontend/`. The frontend uses `http://localhost:5000/api` only in Vite development mode. In a production build, `VITE_API_BASE_URL` is required; the build stops if it is missing.

### Render backend

1. Create a Render web service from this repository and set its root directory to `SathyaComfort/backend` (or `backend` if the repository itself is the `SathyaComfort` folder).
2. Use build command `npm install` and start command `npm start`. `backend/render.yaml` includes the service health check and required settings.
3. In MongoDB Atlas, allow the Render service to reach the cluster. Use an Atlas cluster that supports replica set transactions.
4. Configure `MONGODB_URI` with the Atlas connection string, `JWT_SECRET` with a unique secret, and `CLIENT_URL` with the exact deployed frontend origin, such as `https://your-site.vercel.app`. Set `NODE_ENV=production`. Render supplies `PORT`; do not set it to a fixed value.
5. Optional backend settings include `JWT_EXPIRES_IN`, `PENDING_HOLD_MINUTES`, SMTP/MSG91 credentials, and `CLIENT_URLS` for comma-separated extra frontend origins. Leave notification credentials unset if those integrations are not used.
6. Wait for `GET https://<backend-host>/api/health` to return HTTP 200 with `{"status":"ok","database":"connected"}` before testing bookings.

### Vercel frontend

1. Import the repository into Vercel and set the project root directory to `SathyaComfort/frontend` (or `frontend` when the repository root is `SathyaComfort`).
2. Use `npm run build` and output directory `dist`.
3. Add `VITE_API_BASE_URL=https://<backend-host>/api` in Vercel's environment variables for Production (and Preview if previews should reach the API). This is a public API address, not a secret. Never place `MONGODB_URI`, `JWT_SECRET`, or admin credentials in a `VITE_` variable.
4. Redeploy after setting the variable. `frontend/vercel.json` sends client-side routes to the React app so refreshes on routes such as `/booking` work.
5. Keep the backend CORS `CLIENT_URL` equal to the deployed site's origin, including `https://` and without a path. Use HTTPS for both services.

The example files contain placeholders only. Do not upload either local `.env` file or commit it. Public booking confirmation and cancellation flows should be verified with a test booking in a staging database before launch; do not seed or reset a database containing real bookings.
