import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  increment: vi.fn(),
}));

vi.mock('@/lib/http/counter-store', () => ({ getCounterStore: () => store }));

import { createAuthRateLimitStorage } from '@/lib/auth/rate-limit-storage';

describe('createAuthRateLimitStorage', () => {
  beforeEach(() => {
    store.get.mockReset();
    store.set.mockReset();
    store.increment.mockReset();
  });

  it('reads a stored counter and returns null when absent', async () => {
    const storage = createAuthRateLimitStorage();
    store.get.mockResolvedValueOnce(null);
    expect(await storage.get('k')).toBeNull();
    store.get.mockResolvedValueOnce({ count: 3 });
    expect(await storage.get('k')).toMatchObject({ key: 'k', count: 3 });
  });

  it('writes a counter with a 60 second ttl', async () => {
    await createAuthRateLimitStorage().set('k', { count: 2 });
    expect(store.set).toHaveBeenCalledWith(expect.stringContaining('k'), 2, 60);
  });

  it('allows within the limit, denies over it, and denies on store errors', async () => {
    const storage = createAuthRateLimitStorage();
    store.increment.mockResolvedValueOnce({ count: 1, ttlSec: 10 });
    expect(await storage.consume('k', { window: 60, max: 1 })).toEqual({
      allowed: true,
      retryAfter: null,
    });
    store.increment.mockResolvedValueOnce({ count: 2, ttlSec: 0 });
    expect(await storage.consume('k', { window: 60, max: 1 })).toEqual({
      allowed: false,
      retryAfter: 1,
    });
    store.increment.mockRejectedValueOnce(new Error('down'));
    expect(await storage.consume('k', { window: 60, max: 1 })).toEqual({
      allowed: false,
      retryAfter: 60,
    });
  });
});
