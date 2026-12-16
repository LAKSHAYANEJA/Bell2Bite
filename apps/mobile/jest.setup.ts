const asyncStorageMock = {
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
  getAllKeys: jest.fn(async () => []),
  multiRemove: jest.fn(async () => undefined),
};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: asyncStorageMock,
  ...asyncStorageMock,
}));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

const netInfoMock = {
  fetch: jest.fn(async () => ({ isConnected: true })),
  addEventListener: jest.fn(() => () => undefined),
};

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: netInfoMock,
  ...netInfoMock,
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      extra: {
        appEnv: 'development',
        coreApiUrl: 'http://localhost:4010',
        allowDemoAuth: true,
      },
    },
  },
}));
