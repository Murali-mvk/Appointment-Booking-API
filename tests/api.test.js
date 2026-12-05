require('dotenv').config();

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const Booking = require('../src/models/Booking');
const Slot = require('../src/models/Slot');
const User = require('../src/models/User');
const { createAccessToken } = require('../src/config/jwt');

const testDatabase = `ab_t_${Date.now().toString(36)}_${process.pid.toString(36)}`;
let connected = false;

async function createAccount(role = 'user') {
  const suffix = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const user = await User.create({
    name: `Test ${role}`,
    email: `${role}_${suffix}@example.test`,
    passwordHash: await bcrypt.hash('test-password-123', 4),
    role
  });

  return {
    user,
    token: createAccessToken(user._id)
  };
}

async function createFutureSlot(providerId) {
  const startTime = new Date(Date.now() + 60 * 60 * 1000);
  const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
  return Slot.create({ provider: providerId, startTime, endTime });
}

function withToken(token) {
  return { Authorization: `Bearer ${token}` };
}

beforeAll(async () => {
  if (!process.env.MONGODB_TEST_URI) {
    throw new Error('Set MONGODB_TEST_URI to a transaction-capable test MongoDB deployment.');
  }

  await mongoose.connect(process.env.MONGODB_TEST_URI, {
    dbName: testDatabase,
    serverSelectionTimeoutMS: 10000
  });
  connected = true;

  const topology = mongoose.connection.getClient().topology.description.type;
  if (!['ReplicaSetWithPrimary', 'ReplicaSetNoPrimary', 'Sharded'].includes(topology)) {
    throw new Error('MONGODB_TEST_URI must point to a replica set or sharded deployment.');
  }

  await Promise.all([User.init(), Slot.init(), Booking.init()]);
});

afterEach(async () => {
  if (connected) {
    await Promise.all([
      Booking.deleteMany({}),
      Slot.deleteMany({}),
      User.deleteMany({})
    ]);
  }
});

afterAll(async () => {
  if (connected) {
    try {
      const collectionNames = [
        User.collection.collectionName,
        Slot.collection.collectionName,
        Booking.collection.collectionName
      ];

      for (const name of collectionNames) {
        const exists = await mongoose.connection.db
          .listCollections({ name }, { nameOnly: true })
          .hasNext();

        if (exists) {
          await mongoose.connection.db.dropCollection(name);
        }
      }
    } finally {
      await mongoose.disconnect();
      connected = false;
    }
  }
});

describe('existing authentication and slot routes', () => {
  test('registers and logs in users/providers, and retains provider slot access', async () => {
    const userEmail = `user_${Date.now()}@example.test`;
    const userRegistration = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Test User', email: userEmail, password: 'password-123' });

    expect(userRegistration.status).toBe(201);
    expect(userRegistration.body.user.role).toBe('user');

    const userLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: userEmail, password: 'password-123' });
    expect(userLogin.status).toBe(200);
    expect(userLogin.body.token).toBeTruthy();

    const userProfile = await request(app)
      .get('/api/auth/user/me')
      .set(withToken(userLogin.body.token));
    expect(userProfile.status).toBe(200);
    expect(userProfile.body.user.role).toBe('user');

    const providerEmail = `provider_${Date.now()}@example.test`;
    const providerRegistration = await request(app)
      .post('/api/auth/register/provider')
      .send({ name: 'Test Provider', email: providerEmail, password: 'password-123' });

    expect(providerRegistration.status).toBe(201);
    expect(providerRegistration.body.user.role).toBe('provider');

    const providerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: providerEmail, password: 'password-123' });
    expect(providerLogin.status).toBe(200);

    const providerProfile = await request(app)
      .get('/api/auth/provider/me')
      .set(withToken(providerLogin.body.token));
    expect(providerProfile.status).toBe(200);
    expect(providerProfile.body.user.role).toBe('provider');

    const userCannotViewProviderProfile = await request(app)
      .get('/api/auth/provider/me')
      .set(withToken(userLogin.body.token));
    expect(userCannotViewProviderProfile.status).toBe(403);

    const startTime = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);
    const slotResponse = await request(app)
      .post('/api/slots')
      .set(withToken(providerLogin.body.token))
      .send({ startTime: startTime.toISOString(), endTime: endTime.toISOString() });

    expect(slotResponse.status).toBe(201);

    const userCannotCreateSlot = await request(app)
      .post('/api/slots')
      .set(withToken(userLogin.body.token))
      .send({ startTime: startTime.toISOString(), endTime: endTime.toISOString() });
    expect(userCannotCreateSlot.status).toBe(403);

    const availableSlots = await request(app).get('/api/slots');
    expect(availableSlots.status).toBe(200);
    expect(availableSlots.body.count).toBe(1);
  });
});

describe('booking routes', () => {
  test('books an available slot and returns it with provider details', async () => {
    const { user, token } = await createAccount();
    const { user: provider } = await createAccount('provider');
    const slot = await createFutureSlot(provider._id);

    const response = await request(app)
      .post('/api/bookings')
      .set(withToken(token))
      .send({ slotId: slot._id.toString() });

    expect(response.status).toBe(201);
    expect(response.body.booking.user.toString()).toBe(user._id.toString());
    expect(response.body.booking.slot.provider.name).toBe('Test provider');
    expect((await Slot.findById(slot._id)).isAvailable).toBe(false);

    const myBookings = await request(app)
      .get('/api/bookings/my')
      .set(withToken(token));
    expect(myBookings.status).toBe(200);
    expect(myBookings.body.count).toBe(1);
  });

  test('returns conflict when attempting to book a slot that is already booked', async () => {
    const { token: firstUserToken } = await createAccount();
    const { token: secondUserToken } = await createAccount();
    const { user: provider } = await createAccount('provider');
    const slot = await createFutureSlot(provider._id);
    const body = { slotId: slot._id.toString() };

    const first = await request(app)
      .post('/api/bookings')
      .set(withToken(firstUserToken))
      .send(body);
    const second = await request(app)
      .post('/api/bookings')
      .set(withToken(secondUserToken))
      .send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(await Booking.countDocuments({ slot: slot._id, status: 'booked' })).toBe(1);
  });

  test('rejects a past slot without changing its availability', async () => {
    const { token } = await createAccount();
    const { user: provider } = await createAccount('provider');
    const startTime = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const slot = await Slot.create({
      provider: provider._id,
      startTime,
      endTime: new Date(startTime.getTime() + 60 * 60 * 1000)
    });

    const response = await request(app)
      .post('/api/bookings')
      .set(withToken(token))
      .send({ slotId: slot._id.toString() });

    expect(response.status).toBe(409);
    expect((await Slot.findById(slot._id)).isAvailable).toBe(true);
    expect(await Booking.countDocuments({ slot: slot._id })).toBe(0);
  });

  test('allows only one of two simultaneous booking requests to succeed', async () => {
    const { token: firstUserToken } = await createAccount();
    const { token: secondUserToken } = await createAccount();
    const { user: provider } = await createAccount('provider');
    const slot = await createFutureSlot(provider._id);
    const body = { slotId: slot._id.toString() };

    const responses = await Promise.all([
      request(app).post('/api/bookings').set(withToken(firstUserToken)).send(body),
      request(app).post('/api/bookings').set(withToken(secondUserToken)).send(body)
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await Booking.countDocuments({ slot: slot._id, status: 'booked' })).toBe(1);
    expect((await Slot.findById(slot._id)).isAvailable).toBe(false);
  });

  test('cancels only the owner booking and makes the slot available again', async () => {
    const { token: ownerToken } = await createAccount();
    const { token: otherUserToken } = await createAccount();
    const { user: provider } = await createAccount('provider');
    const slot = await createFutureSlot(provider._id);
    const bookingResponse = await request(app)
      .post('/api/bookings')
      .set(withToken(ownerToken))
      .send({ slotId: slot._id.toString() });
    const bookingId = bookingResponse.body.booking._id;

    const forbiddenCancellation = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(withToken(otherUserToken));
    expect(forbiddenCancellation.status).toBe(403);

    const cancellation = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(withToken(ownerToken));
    expect(cancellation.status).toBe(200);
    expect(cancellation.body.booking.status).toBe('cancelled');
    expect(cancellation.body.booking.cancelledAt).toBeTruthy();
    expect((await Slot.findById(slot._id)).isAvailable).toBe(true);

    const repeatedCancellation = await request(app)
      .patch(`/api/bookings/${bookingId}/cancel`)
      .set(withToken(ownerToken));
    expect(repeatedCancellation.status).toBe(409);
  });

  test('validates booking IDs, dates, authentication, and user-only access', async () => {
    const { token: userToken } = await createAccount();
    const { token: providerToken } = await createAccount('provider');
    const startTime = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

    const unauthenticated = await request(app)
      .post('/api/bookings')
      .send({ slotId: '0123456789abcdef01234567' });
    expect(unauthenticated.status).toBe(401);

    const missingSlotId = await request(app)
      .post('/api/bookings')
      .set(withToken(userToken))
      .send({});
    expect(missingSlotId.status).toBe(400);

    const invalidSlotId = await request(app)
      .post('/api/bookings')
      .set(withToken(userToken))
      .send({ slotId: 'not-an-object-id' });
    expect(invalidSlotId.status).toBe(400);

    const providerCannotBook = await request(app)
      .post('/api/bookings')
      .set(withToken(providerToken))
      .send({ slotId: '0123456789abcdef01234567' });
    expect(providerCannotBook.status).toBe(403);

    const providerCannotListBookings = await request(app)
      .get('/api/bookings/my')
      .set(withToken(providerToken));
    expect(providerCannotListBookings.status).toBe(403);

    const invalidDates = await request(app)
      .post('/api/slots')
      .set(withToken(providerToken))
      .send({ startTime: 'not-a-date', endTime: endTime.toISOString() });
    expect(invalidDates.status).toBe(400);

    const pastStartTime = await request(app)
      .post('/api/slots')
      .set(withToken(providerToken))
      .send({
        startTime: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        endTime: new Date(Date.now() + 60 * 60 * 1000).toISOString()
      });
    expect(pastStartTime.status).toBe(400);

    const endBeforeStart = await request(app)
      .post('/api/slots')
      .set(withToken(providerToken))
      .send({
        startTime: startTime.toISOString(),
        endTime: new Date(startTime.getTime() - 60 * 1000).toISOString()
      });
    expect(endBeforeStart.status).toBe(400);

    const invalidBookingId = await request(app)
      .patch('/api/bookings/not-an-object-id/cancel')
      .set(withToken(userToken));
    expect(invalidBookingId.status).toBe(400);
  });
});
