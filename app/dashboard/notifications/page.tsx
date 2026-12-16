"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { apiDelete, apiPost } from "@/lib/api";
import { decodeVapidKey, deviceSubscribed, disableDevice, enableDevice } from "@/lib/push-subscription";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function supportsPush() {
    return typeof window !== "undefined" && window.isSecureContext
        && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// Browser capabilities are stable for the lifetime of the page.
const subscribeSupport = () => () => {};
const serverSupportsPush = () => false;

export default function NotificationsPage() {
    const [subscribed, setSubscribed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<string | null>(null);
    const supported = useSyncExternalStore(subscribeSupport, supportsPush, serverSupportsPush);

    useEffect(() => {
        let active = true;
        const load = async () => {
            if (!supported) return false;
            const registration = await navigator.serviceWorker.getRegistration("/");
            const existing = registration ? await registration.pushManager.getSubscription() : null;
            return deviceSubscribed(existing, apiPost);
        };
        load()
            .then((result) => { if (active) setSubscribed(result); })
            .catch((err: unknown) => {
                if (active) setError(err instanceof Error ? err.message : "Unable to load notification settings.");
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [supported]);

    const changeSubscription = async () => {
        setError(null);
        setStatus(null);
        setSaving(true);
        try {
            // Ask while the click still has user activation (especially Safari).
            let key: Uint8Array | undefined;
            if (!subscribed) {
                if (!VAPID_PUBLIC_KEY) throw new Error("Push alerts are not configured for this deployment yet.");
                key = decodeVapidKey(VAPID_PUBLIC_KEY);
                const permission = Notification.permission === "granted"
                    ? "granted"
                    : await Notification.requestPermission();
                if (permission !== "granted") throw new Error("Allow notifications in your browser to turn on push alerts.");
            }
            const registration = await navigator.serviceWorker.getRegistration("/");
            const existing = registration ? await registration.pushManager.getSubscription() : null;
            // Never act on an account-wide flag or a stale status from another tab.
            const current = await deviceSubscribed(existing, apiPost);
            setSubscribed(current);
            if (subscribed !== current) {
                setStatus("Push settings changed. Review the current setting and try again.");
                return;
            }
            if (current) {
                const removed = await disableDevice(existing, apiDelete);
                setSubscribed(false);
                if (!removed) {
                    setError("Push alerts are off on the server. Browser cleanup failed; remove the subscription in browser settings.");
                } else {
                    setStatus("Push alerts are turned off for this device.");
                }
                return;
            }
            if (!key) throw new Error("Review the current push setting and try again.");
            await navigator.serviceWorker.register("/sw.js");
            const ready = await navigator.serviceWorker.ready;
            await enableDevice(ready.pushManager, key, apiPost);
            setSubscribed(true);
            setStatus("Push alerts are enabled for this device.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to update push alert settings.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <header>
                <h1>Notification settings</h1>
                <p className="mt-2 dls-muted">
                    Choose whether this device can receive high priority federal civic alerts.
                </p>
            </header>
            <section className="dls-card">
                <h2 className="leading-tight">Browser push alerts</h2>
                <p className="mt-2 dls-muted">
                    Alerts are intended for time sensitive public actions. Your browser may ask you to allow notifications.
                    You can turn them off here or in your browser settings.
                </p>
                {!supported && (
                    <p className="mt-4 text-sm text-amber-800" role="status">
                        This browser does not support web push notifications.
                    </p>
                )}
                {error && <p className="mt-4 text-sm text-red-800" role="alert">{error}</p>}
                {status && <p className="mt-4 text-sm text-green-800" role="status">{status}</p>}
                <button
                    type="button"
                    onClick={() => void changeSubscription()}
                    disabled={!supported || loading || saving}
                    className="dls-button mt-5"
                >
                    {loading ? "Loading…" : saving ? "Saving…" : subscribed ? "Turn off push alerts" : "Turn on push alerts"}
                </button>
                <p className="mt-4 text-sm text-gray-500">
                    {subscribed ? "This browser is subscribed." : "This browser is not subscribed."}
                </p>
            </section>
        </div>
    );
}
