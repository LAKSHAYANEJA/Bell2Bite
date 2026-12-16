module.exports = {
  rootDir: __dirname,
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testMatch: ['<rootDir>/test/**/*.test.(ts|tsx)'],
  transformIgnorePatterns: [
    '/node_modules/(?!(.pnpm|react-native|@react-native|@react-native-community|expo|@expo|@expo-google-fonts|react-navigation|@react-navigation|@sentry/react-native|native-base|standard-navigation|@bell2bite))',
    '/node_modules/react-native-reanimated/plugin/',
    '/node_modules/react-native-worklets/plugin/',
    '/node_modules/@react-native/babel-preset/',
  ],
};
