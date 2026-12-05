# Appointment Booking API

The project includes setup and data modeling, authentication and roles, provider slot management, and appointment booking/cancellation. Booking operations and provider slot creation use Joi validation and MongoDB transactions.

## Requirements

- Node.js 18 or later
- npm
- A MongoDB Atlas cluster (or another MongoDB deployment)

## Install and configure

From the project directory:

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` and set your MongoDB connection string and a private JWT secret. In Atlas, create a database user and allow your current IP address under Network Access. Keep secrets in `.env`; it is ignored by Git.

Example format (replace every placeholder):

```text
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/appointment_booking?retryWrites=true&w=majority
```

If the database password contains reserved URL characters, URL-encode them before putting the password in the URI.

Generate a JWT secret locally (at least 32 characters) and copy the output into `JWT_SECRET` in `.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `JWT_EXPIRES_IN` to a `jsonwebtoken` duration such as `1h` or `1d`. To log in as seeded development providers, set `SEED_PROVIDER_PASSWORD` to a development-only password of 8 to 72 UTF-8 bytes.

## Start the server

```powershell
npm start
```

The server listens on the port in `.env` (default `3000`) and attempts a MongoDB connection. A successful connection is logged as `MongoDB connected successfully.` The API process remains available if MongoDB is unreachable so the health endpoint can report the database as unavailable.

## Health check

- **Method:** `GET`
- **URL:** `http://localhost:3000/api/health`
- **Headers/body:** None

When MongoDB is connected, expect HTTP `200`:

```json
{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-01-01T00:00:00.000Z"
}
```

When it is disconnected, expect HTTP `503` and `"status": "unavailable"`. The timestamp will reflect the request time.

## Authentication endpoints

All registration and login requests use JSON (`Content-Type: application/json`).

### Register a user

- **Method/URL:** `POST http://localhost:3000/api/auth/register`
- **Body:**

```json
{
  "name": "Morgan Lee",
  "email": "morgan@example.com",
  "password": "change-this-password"
}
```

Returns HTTP `201`, a signed JWT, and the public user profile. The password is stored as a bcrypt hash and is never returned.

### Register a provider

- **Method/URL:** `POST http://localhost:3000/api/auth/register/provider`
- **Body:** Same fields as user registration.

Returns HTTP `201` with the profile role set to `provider`.

### Log in

- **Method/URL:** `POST http://localhost:3000/api/auth/login`
- **Body:**

```json
{
  "email": "morgan@example.com",
  "password": "change-this-password"
}
```

Returns HTTP `200` with a JWT and public profile. Incorrect credentials return HTTP `401`; an already-registered email returns HTTP `409`.

### View the authenticated profile

- **Method/URL:** `GET http://localhost:3000/api/auth/me`
- **Header:** `Authorization: Bearer <token>`

The role-specific profile routes `GET /api/auth/provider/me` and `GET /api/auth/user/me` additionally require the matching role. Missing/invalid tokens return HTTP `401`; a valid token with the wrong role returns HTTP `403`.

## Slots and bookings

Protected requests use `Authorization: Bearer <token>`.

### Create a slot

- **Method/URL:** `POST http://localhost:3000/api/slots`
- **Role:** Provider
- **Body:**

```json
{
  "startTime": "2027-01-15T09:00:00.000Z",
  "endTime": "2027-01-15T10:00:00.000Z"
}
```

Returns HTTP `201`. Both values must be valid dates, the start must be in the future, and the end must be after the start. Invalid input returns HTTP `400`; a duplicate provider/time slot returns HTTP `409`.

### List available slots

- **Method/URL:** `GET http://localhost:3000/api/slots`
- **Role:** Public
- **Optional filter:** `GET http://localhost:3000/api/slots?providerId=<provider-id>`

Returns HTTP `200` with available future slots and provider names/emails.

### Book an appointment

- **Method/URL:** `POST http://localhost:3000/api/bookings`
- **Role:** Authenticated user
- **Body:**

```json
{
  "slotId": "<24-character-slot-id>"
}
```

Returns HTTP `201` with the booking and its slot/provider information. A missing or malformed ID returns HTTP `400`; a nonexistent slot returns HTTP `404`; an unavailable or past slot returns HTTP `409`.

### View your bookings

- **Method/URL:** `GET http://localhost:3000/api/bookings/my`
- **Role:** Authenticated user

Returns HTTP `200` with the user's bookings, associated slots, and provider information. Providers receive HTTP `403`.

### Cancel your booking

- **Method/URL:** `PATCH http://localhost:3000/api/bookings/<booking-id>/cancel`
- **Role:** Authenticated user who owns the booking
- **Body:** None

Returns HTTP `200` with the cancelled booking. Invalid booking IDs return HTTP `400`; a missing booking returns HTTP `404`; another user's booking returns HTTP `403`; an already-cancelled booking returns HTTP `409`. Successful cancellation makes the slot available again.

### Error response examples

Validation errors return HTTP `400`, for example:

```json
{
  "message": "Validation failed.",
  "errors": ["Slot ID is required."]
}
```

Booking conflicts return HTTP `409`:

```json
{
  "message": "This appointment slot is already booked."
}
```

Unexpected errors return a generic HTTP `500` message. Stack traces and database details are not included in API responses.

Booking and cancellation update the Booking and Slot documents in a MongoDB transaction. Transactions require a replica set or sharded deployment; MongoDB Atlas replica set deployments support this.

## Seed development data

Set both a valid MongoDB URI and `SEED_PROVIDER_PASSWORD` in `.env`, then run:

```powershell
npm run seed
```

This idempotently adds three sample provider accounts and 63 one-hour appointment slots (three per provider per day) for the next seven days. The same development-only password is assigned to the three seeded providers. Slot times are generated in UTC.

## Tests

Install dependencies with `npm install`. The integration tests use Jest and Supertest and require `MONGODB_TEST_URI` to point to a replica-set or sharded **test** deployment. The test suite creates a uniquely named temporary database and removes its test collections when it finishes; use a test account with permission to create and drop collections, not production credentials.

In PowerShell, set the test URI and run:

```powershell
$env:MONGODB_TEST_URI = "mongodb+srv://<test-user>:<password>@<cluster-url>/?retryWrites=true&w=majority"
npm test
Remove-Item Env:\MONGODB_TEST_URI
```

The suite covers authentication and existing slot routes, booking, duplicate and concurrent booking attempts, cancellation/slot restoration, ownership, role restrictions, and invalid input.

## Module 1 data models

- `src/models/User.js` stores a user's name, unique email, role, and bcrypt password hash.
- `src/models/Slot.js` references its provider and stores its start/end times and availability. A provider cannot have an exact duplicate slot.
- `src/models/Booking.js` references a user and slot. Its partial unique index allows at most one active booking per slot while retaining cancelled booking history.
- `src/config/db.js` owns the Mongoose connection.
- `src/app.js` mounts the auth, slot, and booking routes and defines the health-check endpoint.
- `src/server.js` starts Express and reports database connection failures.
- `src/controllers/authController.js` implements user/provider registration and login.
- `src/config/jwt.js`, `src/middleware/authMiddleware.js`, and `src/middleware/roleMiddleware.js` create and verify JWTs and enforce roles.
- `scripts/seed.js` creates repeatable sample providers and future slots.

