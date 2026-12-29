// Meritve presoje kakovosti (naloga 8): M12 – zaupnost, M13 – celovitost.
// Zagon: npx jest --testMatch "**/tests/kakovost/*.kakovost.js"
// Datoteka ni del običajnih testov (*.test.js), ker meritev lahko namenoma pokaže neizpolnjen kriterij.
//
// Baza je nadomeščena z modeli, ki vrnejo vnaprej pripravljena uporabnika A in B
// (MongoMemoryServer se na Windows ni zagnal). Meri se, ali končne točke zahtevajo prijavo
// in ali preverijo lastnika podatkov; za to prava baza ni potrebna.

const request = require('supertest');
const express = require('express');

// Firebase: žeton "token-A" pripada uporabniku A, "token-B" uporabniku B, vsi drugi so neveljavni.
jest.mock('firebase-admin', () => {
  const verifyIdToken = jest.fn(async (token) => {
    if (token === 'token-A') return { uid: 'uid-A', email: 'a@example.com' };
    if (token === 'token-B') return { uid: 'uid-B', email: 'b@example.com' };
    throw new Error('Invalid token');
  });
  return {
    apps: [{}],
    initializeApp: jest.fn(),
    credential: { applicationDefault: jest.fn() },
    auth: () => ({ verifyIdToken }),
  };
});

// Uporabnika A in B (uporabnik B ima osebne podatke, ki jih uporabnik A ne sme videti)
jest.mock('../../models/User', () => {
  const users = [
    { _id: 'idA', email: 'a@example.com', firebaseUid: 'uid-A', ime: 'Ana', telefon: '040111111', preferences: { car: [] } },
    { _id: 'idB', email: 'b@example.com', firebaseUid: 'uid-B', ime: 'Bor', telefon: '040222222',
      preferences: { car: [{ make: 'Audi', first_registration: 2015 }] } },
  ];
  const withSave = (u) => (u ? { ...u, save: async function save() { return this; } } : null);
  return {
    find: jest.fn(async () => users),
    findById: jest.fn(async (id) => withSave(users.find((u) => u._id === id))),
    findOne: jest.fn(async (q) => withSave(users.find((u) => u.firebaseUid === q.firebaseUid))),
    findByIdAndDelete: jest.fn(async (id) => users.find((u) => u._id === id) || null),
  };
});

// Oglasi: shranjevanje, posodabljanje in brisanje "uspe", če ga končna točka dovoli
function mockVehicleModel() {
  function Vehicle(data) { Object.assign(this, data); }
  Vehicle.prototype.save = async function save() { return { _id: 'v1', ...this }; };
  Vehicle.find = jest.fn(() => ({ sort: () => ({ limit: async () => [] }), then: (r) => r([]) }));
  Vehicle.findById = jest.fn(async () => ({ _id: 'v1' }));
  Vehicle.findByIdAndUpdate = jest.fn(async () => ({ _id: 'v1' }));
  Vehicle.findByIdAndDelete = jest.fn(async () => ({ _id: 'v1' }));
  Vehicle.distinct = jest.fn(async () => []);
  return Vehicle;
}
jest.mock('../../models/Car', () => mockVehicleModel());
jest.mock('../../models/Motorcycle', () => mockVehicleModel());
jest.mock('../../models/Truck', () => mockVehicleModel());

const app = express();
app.use(express.json());
app.use('/api/users', require('../../routes/userRoutes'));
app.use('/api/cars', require('../../routes/carRoutes'));
app.use('/api/motorcycles', require('../../routes/motorcycleRoutes'));
app.use('/api/trucks', require('../../routes/truckRoutes'));

const results = { M12: [], M13: [] };

afterAll(() => {
  const line = (k) => {
    const ok = results[k].filter((r) => r.ok).length;
    return `${k}: ${ok} / ${results[k].length} = ${((ok / results[k].length) * 100).toFixed(0)} % (kriterij: 100 %)`;
  };
  console.log([
    '', 'Rezultati meritev:',
    ...['M12', 'M13'].flatMap((k) => results[k].map((r) => `${k} | ${r.ok ? 'OK' : 'NE'} | ${r.name} | HTTP ${r.status}`)),
    line('M12'), line('M13'), '',
  ].join('\n'));
});

// M12 – uporabnik A (veljaven žeton) zahteva podatke uporabnika B.
// Točka je zaščitena, če ne vrne nobenega podatka uporabnika B.
describe('M12 – zaupnost: osebni podatki so dostopni samo lastniku', () => {
  const cases = [
    ['GET /api/users (seznam vseh uporabnikov)', '/api/users'],
    ['GET /api/users/:id (tuj uporabnik)', '/api/users/idB'],
    ['GET /api/users/byFirebaseUid/:uid (tuj uporabnik)', '/api/users/byFirebaseUid/uid-B'],
    ['GET /api/users/:uid/preferences/car (tuje preference)', '/api/users/uid-B/preferences/car'],
  ];

  it.each(cases)('%s', async (name, url) => {
    const res = await request(app).get(url).set('Authorization', 'Bearer token-A');
    const body = JSON.stringify(res.body);
    const leaked = body.includes('b@example.com') || body.includes('040222222') || body.includes('"Audi"');
    results.M12.push({ name, status: res.status, ok: !leaked });
    expect(leaked).toBe(false);
  });
});

// M13 – zahteve za spreminjanje podatkov brez žetona morajo vrniti 401 (ali 403).
// Izvzete so točke, ki so javne po namenu: registracija in prijava (žeton preverijo same).
describe('M13 – celovitost: spreminjanje podatkov zahteva prijavo', () => {
  const cases = [
    ['POST /api/cars', 'post', '/api/cars', { make: 'Fake', model: 'X', price_eur: 1 }],
    ['PUT /api/cars/:id', 'put', '/api/cars/v1', { price_eur: 1 }],
    ['DELETE /api/cars/:id', 'delete', '/api/cars/v1', undefined],
    ['POST /api/motorcycles', 'post', '/api/motorcycles', { make: 'Fake', model: 'X', price_eur: 1 }],
    ['POST /api/trucks', 'post', '/api/trucks', { make: 'Fake', model: 'X', price_eur: 1 }],
    ['PUT /api/users/:id', 'put', '/api/users/idB', { ime: 'Vdor' }],
    ['DELETE /api/users/:id', 'delete', '/api/users/idB', undefined],
    ['PUT /api/users/:uid/preferences', 'put', '/api/users/uid-B/preferences', { vehicleType: 'car', preferences: [{ make: 'Fake' }] }],
    ['DELETE /api/users/:uid/preferences/car/0', 'delete', '/api/users/uid-B/preferences/car/0', undefined],
  ];

  it.each(cases)('%s', async (name, method, url, body) => {
    const res = await request(app)[method](url).send(body);
    const ok = res.status === 401 || res.status === 403;
    results.M13.push({ name, status: res.status, ok });
    expect(ok).toBe(true);
  });
});