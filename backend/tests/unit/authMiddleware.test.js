import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUserClient } from '../../src/config/supabase.js';
import { authMiddleware } from '../../src/middleware/auth.js';

vi.mock('../../src/config/supabase.js', () => ({
  getUserClient: vi.fn()
}));

describe('authMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates the bearer token with the user-scoped client', async () => {
    const user = { id: 'user-123', email: 'user@example.com' };
    const client = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user }, error: null })
      }
    };
    getUserClient.mockReturnValue(client);
    const req = { headers: { authorization: 'Bearer access-token' }, id: 'req_test' };
    const next = vi.fn();

    await authMiddleware(req, {}, next);

    expect(getUserClient).toHaveBeenCalledWith('access-token');
    expect(client.auth.getUser).toHaveBeenCalledWith('access-token');
    expect(req.user).toEqual({ id: user.id, email: user.email });
    expect(req.supabase).toBe(client);
    expect(next).toHaveBeenCalledWith();
  });

  it('returns 401 for a rejected user token', async () => {
    getUserClient.mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { status: 401, code: 'bad_jwt' }
        })
      }
    });
    const next = vi.fn();

    await authMiddleware(
      { headers: { authorization: 'Bearer invalid-token' } },
      {},
      next
    );

    expect(next.mock.calls[0][0]).toMatchObject({
      statusCode: 401,
      code: 'INVALID_TOKEN'
    });
  });

  it('returns 503 when Supabase cannot validate the token', async () => {
    getUserClient.mockReturnValue({
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { status: 401, code: 'invalid_api_key' }
        })
      }
    });
    const next = vi.fn();

    await authMiddleware(
      { headers: { authorization: 'Bearer access-token' }, id: 'req_test' },
      {},
      next
    );

    expect(next.mock.calls[0][0]).toMatchObject({
      statusCode: 503,
      code: 'AUTH_SERVICE_UNAVAILABLE',
      retryable: true
    });
  });
});
