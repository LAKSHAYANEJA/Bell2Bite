import { validateApiBaseUrl } from '@bell2bite/domain';
import { useAppStore } from '../src/store/app-store';

describe('Bell2Bite Mobile configuration & store', () => {
  it('blocks localhost URLs in staging and production environments', () => {
    expect(validateApiBaseUrl('http://localhost:4000', 'production').valid).toBe(false);
    expect(validateApiBaseUrl('http://10.0.2.2:4000', 'staging').valid).toBe(false);
    expect(validateApiBaseUrl('https://staging-api.bell2bite.app', 'staging').valid).toBe(true);
    expect(validateApiBaseUrl('https://api.bell2bite.app', 'production').valid).toBe(true);
  });

  it('tracks session and client preferences cleanly in Zustand', () => {
    const store = useAppStore.getState();
    store.setAuthenticated({
      id: '11111111-1111-4111-8111-111111111101',
      display_name: 'Maya K.',
      campus_zone_id: 'north_quad',
      role: 'student',
      status: 'active',
      created_at: '2026-12-15T06:00:00Z',
    });

    expect(useAppStore.getState().sessionStatus).toBe('authenticated');
    expect(useAppStore.getState().authUser?.display_name).toBe('Maya K.');

    useAppStore.getState().setUnauthenticated('Session expired');
    expect(useAppStore.getState().sessionStatus).toBe('unauthenticated');
    expect(useAppStore.getState().sessionExpiredReason).toBe('Session expired');
  });
});
