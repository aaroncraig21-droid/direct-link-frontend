const PUSH_ENDPOINT = "/notifications/push-subscription";

type Write = (endpoint: string, data: Record<string, unknown>) => Promise<unknown>;

export function decodeVapidKey(value: string): Uint8Array {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Push alerts are not configured correctly.");
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const raw = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
    const key = Uint8Array.from(raw, (character) => character.charCodeAt(0));
    if (key.length !== 65 || key[0] !== 4) throw new Error("Push alerts are not configured correctly.");
    return key;
}

export async function deviceSubscribed(existing: PushSubscription | null, post: Write): Promise<boolean> {
    if (!existing) return false;
    const result = await post(`${PUSH_ENDPOINT}/status`, { endpoint: existing.endpoint });
    if (typeof (result as { subscribed?: unknown } | null)?.subscribed !== "boolean") {
        throw new Error("Unable to determine this device's push settings.");
    }
    return (result as { subscribed: boolean }).subscribed;
}

export async function enableDevice(manager: PushManager, key: Uint8Array, post: Write): Promise<void> {
    const existing = await manager.getSubscription();
    if (existing) {
        // Recheck on click (another tab may have already enabled this device).
        if (await deviceSubscribed(existing, post)) return;
        // Never silently revive an expired or other-account endpoint.
        if (!await existing.unsubscribe() && await manager.getSubscription()) {
            throw new Error("Unable to replace the previous browser subscription.");
        }
    }
    const subscription = await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource });
    try {
        await post(PUSH_ENDPOINT, { subscription: subscription.toJSON() });
    } catch (error) {
        // A failed or lost response must not leave a usable unconfirmed local subscription.
        await subscription.unsubscribe().catch(() => false);
        throw error;
    }
}

export async function disableDevice(existing: PushSubscription | null, remove: Write): Promise<boolean> {
    if (!existing) return true;
    // Revoke on the server first. A failed API call must not lose the endpoint needed for retry.
    await remove(PUSH_ENDPOINT, { endpoint: existing.endpoint });
    return existing.unsubscribe().catch(() => false);
}
