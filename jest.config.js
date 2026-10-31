/**
 * Two projects:
 *  - logic: pure TypeScript domain + database tests, run in Node (real SQLite via better-sqlite3)
 *  - ui:    React Native component tests via jest-expo
 */
const shared = {
  preset: 'jest-expo',
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  setupFilesAfterEnv: [],
  // jest-expo's default list plus ESM-only packages we use (uuid v14+).
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@shopify/.*|uuid|standard-navigation)',
  ],
};

module.exports = {
  // A throwaway PostgreSQL server for the sync tests (skipped when Postgres isn't installed).
  globalSetup: '<rootDir>/tests/pg/globalSetup.js',
  globalTeardown: '<rootDir>/tests/pg/globalTeardown.js',
  projects: [
    {
      ...shared,
      displayName: 'logic',
      testEnvironment: 'node',
      testMatch: [
        '<rootDir>/src/{core,db,data,lib,sync,services,features,ui}/**/*.test.ts',
        '<rootDir>/tests/**/*.test.ts',
      ],
    },
    {
      ...shared,
      displayName: 'ui',
      testMatch: ['<rootDir>/src/**/*.test.tsx'],
      setupFilesAfterEnv: ['<rootDir>/jest.setup.ui.js'],
    },
  ],
};
