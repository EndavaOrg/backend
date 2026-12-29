/** @type {import('jest').Config} */
const config = {
  clearMocks: true,
  collectCoverage: false,
  coverageDirectory: "coverage",
  coverageProvider: "v8",

  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.js'],
  // Zagon MongoMemoryServer (MongoDB 8) v beforeAll na GitHub Actions traja več kot privzetih 5 s.
  // Ta omejitev velja tudi za beforeAll/afterAll.
  testTimeout: 60000,
  verbose: true
};

module.exports = config;
