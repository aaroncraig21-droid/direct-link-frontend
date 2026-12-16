"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;

// Account forms should submit only after React can handle the request.
export function useHydrated() {
    return useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
}
