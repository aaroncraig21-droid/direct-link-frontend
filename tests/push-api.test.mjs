import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiDelete, apiPost, clearAuthToken } from '../lib/api.ts';

test('push writes carry session credentials and rotate CSRF after login', async t => {
    const old = process.env.NEXT_PUBLIC_API_URL;
    process.env.NEXT_PUBLIC_API_URL = 'https://api.example.test/api/v1';
    clearAuthToken();
    t.after(() => {
        clearAuthToken();
        if (old === undefined) delete process.env.NEXT_PUBLIC_API_URL;
        else process.env.NEXT_PUBLIC_API_URL = old;
    });
    let tokens = 0;
    const writes = [];
    t.mock.method(globalThis, 'fetch', async (url, init) => {
        assert.equal(init.credentials, 'include');
        const path = new URL(url).pathname;
        assert.equal(new URL(url).origin, 'https://api.example.test');
        if (path.endsWith('/auth/csrf')) return Response.json({ csrf_token: `token-${++tokens}` });
        assert.equal(init.headers.get('X-CSRF-Token'), `token-${tokens}`);
        assert.equal(init.headers.get('Authorization'), null);
        assert.equal(init.headers.get('Content-Type'), 'application/json');
        writes.push([path, init.method, JSON.parse(init.body)]);
        return Response.json({ status: 'ok', subscribed: true });
    });
    const endpoint = 'https://fcm.googleapis.com/synthetic';
    const subscription = { endpoint, keys: { p256dh: 'fake', auth: 'fake' } };
    await apiPost('/auth/login', { email: 'offline@example.test', password: 'fixture' });
    await apiPost('/notifications/push-subscription/status', { endpoint });
    await apiPost('/notifications/push-subscription', { subscription });
    await apiDelete('/notifications/push-subscription', { endpoint });
    assert.equal(tokens, 2);
    assert.deepEqual(writes.slice(1), [
        ['/api/v1/notifications/push-subscription/status', 'POST', { endpoint }],
        ['/api/v1/notifications/push-subscription', 'POST', { subscription }],
        ['/api/v1/notifications/push-subscription', 'DELETE', { endpoint }],
    ]);
});
