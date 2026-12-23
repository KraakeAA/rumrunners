"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ENERGY_TICK_MS, pointsToTick } from "@/lib/game";

type Ready = Record<string, number>;

// Keeps energy and per-job cooldowns in step with the server. Energy comes back once a minute on the clock
// (a lump at a time), and the bar does the same between server checks.
// k0 is the number of the one-minute tick that was running when the snapshot was taken, and nextAt is when the
// next one lands (on this device's clock).
type Snap = { energy: number; max: number; rate: number; k0: number; nextAt: number };

export function useActionStatus(initial: { energy: number; maxEnergy: number }) {
  const [snap, setSnap] = useState<Snap>(() => ({
    energy: initial.energy,
    max: initial.maxEnergy,
    rate: 15,
    k0: Math.floor(Date.now() / ENERGY_TICK_MS),
    nextAt: (Math.floor(Date.now() / ENERGY_TICK_MS) + 1) * ENERGY_TICK_MS
  }));
  const [crimeReady, setCrimeReady] = useState<Ready>({});
  const [theftReady, setTheftReady] = useState<Ready>({});
  const [jailEnds, setJailEnds] = useState(0);
  const [unreadMail, setUnreadMail] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const refreshing = useRef(false);
  // A refresh asked for while another is still running (for example straight after a theft) is run again afterwards, so it is never lost.
  const queued = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshing.current) {
      queued.current = true;
      return;
    }
    refreshing.current = true;
    try {
      do {
        queued.current = false;
        try {
          const response = await fetch("/api/game/crime", { cache: "no-store" });
          if (!response.ok) continue;
          const d = await response.json();
          const at = Date.now();
          const rate = Number(d.regenRate) > 0 ? Number(d.regenRate) : 15;
          const k0 = Number.isFinite(Number(d.regenTick)) && Number(d.regenTick) > 0 ? Number(d.regenTick) : Math.floor(at / ENERGY_TICK_MS);
          const wait = Number(d.nextEnergyMs) > 0 ? Number(d.nextEnergyMs) : ENERGY_TICK_MS - (at % ENERGY_TICK_MS);
          setSnap({ energy: d.energy, max: d.maxEnergy, rate, k0, nextAt: at + wait });
          const toReady = (o: Record<string, number>) =>
            Object.fromEntries(
              Object.entries(o ?? {}).map(([k, secs]) => [k, at + secs * 1000])
            );
          setCrimeReady(toReady(d.crimes));
          setTheftReady(toReady(d.thefts));
          setJailEnds(d.jail > 0 ? at + d.jail * 1000 : 0);
          setUnreadMail(Number(d.unreadMail) || 0);
        } catch {
          /* keep what we have */
        }
      } while (queued.current);
    } finally {
      refreshing.current = false;
    }
  }, []);

  useEffect(() => {
    refresh();
    // Re-check with the server now and then so the screen never drifts.
    const t = window.setInterval(refresh, 60000);
    // Using a cigarette or a coffee in the Character panel sends "rr:energy": fetch the new energy at once.
    window.addEventListener("rr:energy", refresh);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("rr:energy", refresh);
    };
  }, [refresh]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const lumps = now >= snap.nextAt ? Math.floor((now - snap.nextAt) / ENERGY_TICK_MS) + 1 : 0;
  const gained = snap.energy >= snap.max ? 0 : pointsToTick(snap.rate, snap.k0 + lumps) - pointsToTick(snap.rate, snap.k0);
  const energy = Math.min(snap.max, snap.energy + gained);
  const nextEnergyIn =
    energy >= snap.max ? 0 : Math.max(1, Math.ceil((snap.nextAt + lumps * ENERGY_TICK_MS - now) / 1000));
  // How many points the next lump brings (always the same whole number: 15 at rank 1, 13 at the top rank).
  const nextLump = pointsToTick(snap.rate, snap.k0 + lumps + 1) - pointsToTick(snap.rate, snap.k0 + lumps);

  // Used right after a job: set the new total but keep the running clock.
  const setEnergy = useCallback((value: number) => {
    setSnap((s) => {
      const t = Date.now();
      const l = t >= s.nextAt ? Math.floor((t - s.nextAt) / ENERGY_TICK_MS) + 1 : 0;
      return { ...s, energy: value, k0: s.k0 + l, nextAt: s.nextAt + l * ENERGY_TICK_MS };
    });
  }, []);

  // The quick jail check in the game screen hands over your own time left, so being busted out (or locked up) by
  // someone else shows at once instead of at the next minute check.
  const syncJail = useCallback((secs: number) => {
    const end = secs > 0 ? Date.now() + secs * 1000 : 0;
    setJailEnds((cur) => (end === 0 ? 0 : cur === 0 || Math.abs(cur - end) > 2500 ? end : cur));
  }, []);

  const left = (ready: Ready, key: string | number) =>
    Math.max(0, Math.ceil(((ready[String(key)] ?? 0) - now) / 1000));

  return {
    energy,
    maxEnergy: snap.max,
    nextEnergyIn,
    regenRate: snap.rate,
    nextLump,
    unreadMail,
    crimeLeft: (id: string) => left(crimeReady, id),
    theftLeft: (level: number) => left(theftReady, level),
    jailLeft: Math.max(0, Math.ceil((jailEnds - now) / 1000)),
    setEnergy,
    syncJail,
    refresh
  };
}

export const clock = (secs: number) =>
  `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
