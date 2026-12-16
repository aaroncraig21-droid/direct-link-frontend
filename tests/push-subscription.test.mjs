import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeVapidKey, deviceSubscribed, disableDevice, enableDevice } from '../lib/push-subscription.ts';

const endpoint = 'https://fcm.googleapis.com/test-device';
const validKey = Uint8Array.from([4, ...Array(64).fill(1)]);
const fake = (unsubscribe = async () => true) => ({ endpoint, unsubscribe, toJSON: () => ({ endpoint, keys: { auth: 'fake', p256dh: 'fake' } }) });

test('a new browser is off without querying account-wide status', async () => {
    assert.equal(await deviceSubscribed(null, async () => assert.fail('unexpected request')), false);
});
test('status checks only the current endpoint, using POST body', async () => {
    assert.equal(await deviceSubscribed(fake(), async (path, data) => {
        assert.equal(path, '/notifications/push-subscription/status');
        assert.deepEqual(data, { endpoint });
        return { subscribed: false };
    }), false);
    await assert.rejects(deviceSubscribed(fake(), async () => ({})));
});
test('stale subscription is replaced only on explicit enable', async () => {
    const calls = [];
    const fresh = fake();
    const manager = { getSubscription: async () => fake(async () => { calls.push('unsubscribe'); return true; }), subscribe: async options => { assert.deepEqual(options.applicationServerKey, validKey); calls.push('subscribe'); return fresh; } };
    await enableDevice(manager, validKey, async (path, data) => {
        if (path.endsWith('/status')) return { subscribed: false };
        assert.deepEqual(data, { subscription: fresh.toJSON() });
        calls.push('save');
    });
    assert.deepEqual(calls, ['unsubscribe', 'subscribe', 'save']);
});
test('failed server write cleans up new browser subscription', async () => {
    let removed = false;
    await assert.rejects(enableDevice({ getSubscription: async () => null, subscribe: async () => fake(async () => { removed = true; return true; }) }, validKey, async () => { throw Error('401'); }), /401/);
    assert.equal(removed, true);
});
test('opt-out deletes only this endpoint before browser cleanup', async () => {
    const calls = [];
    const sub = fake(async () => { calls.push('browser'); return false; });
    assert.equal(await disableDevice(sub, async (path, data) => { assert.equal(path, '/notifications/push-subscription'); assert.deepEqual(data, { endpoint }); calls.push('server'); }), false);
    assert.deepEqual(calls, ['server', 'browser']);
    await assert.rejects(disableDevice(fake(async () => assert.fail('must preserve endpoint')), async () => { throw Error('403'); }), /403/);
});
test('VAPID key shape is validated without provider calls', () => {
    assert.deepEqual(decodeVapidKey(Buffer.from(validKey).toString('base64url')), validKey);
    for (const key of ['', 'not-a-key', 'bad+key', Buffer.alloc(65).toString('base64url')]) assert.throws(() => decodeVapidKey(key));
});
