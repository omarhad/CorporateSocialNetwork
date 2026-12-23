module.exports = {
  testEnvironment: 'jsdom',
  setupFiles: ['<rootDir>/jest.polyfills.cjs'],
  setupFilesAfterEnv: ['<rootDir>/src/setupTests.ts'],
  testMatch: ['<rootDir>/src/**/*.(test|spec).[jt]s?(x)'],
  transform: { '^.+\\.[jt]sx?$': ['ts-jest', { tsconfig: { module: 'CommonJS', moduleResolution: 'Node', jsx: 'react-jsx' } }] },
  moduleNameMapper: { '\\.(css|scss|sass|less)$': '<rootDir>/jest.styleMock.cjs' },
  resetMocks: true,
};