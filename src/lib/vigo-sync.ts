import { desc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  occupancySnapshots,
  parkingZones,
  spotReports,
  syncState,
} from "@/db/schema";
import type { SyncStatusDTO } from "./types";
import { getMadridTimeParts } from "./utils";

const VIGO_OPEN_DATA_URL =
  "https://datos.vigo.org/data/trafico/parkings-ocupacion.json";
const SYNC_KEY = "vigo_parkings";
const AUTO_SYNC_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes
const MANUAL_MIN_INTERVAL_MS = 10 * 1000; // 10 seconds
const SNAPSHOT_MIN_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

interface VigoLiveParkingItem {
  id: number;
  id_parking: number;
  nombre: string;
  plazaslibres: number;
  totalplazas: number;
  ocupacion: number;
  lat: number;
  lon: number;
  fechahora: string;
}

let inFlightSync: Promise<SyncStatusDTO> | null = null;

function parseVigoMadridTimestamp(raw: string | undefined): Date | null {
  if (!raw || typeof raw !== "string") return null;
  // Format: "2026-12-13 22:11:00" in Europe/Madrid
  const match = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/
  );
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  // Determine Madrid offset (CET +01:00 or CEST +02:00) for that date
  const approxUtc = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`);
  if (Number.isNaN(approxUtc.getTime())) return null;
  const madridStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    timeZoneName: "shortOffset",
  }).format(approxUtc);
  const offsetMatch = madridStr.match(/GMT([+-]\d{1,2})/);
  const offsetHours = offsetMatch ? Number.parseInt(offsetMatch[1], 10) : 1;
  const sign = offsetHours >= 0 ? "+" : "-";
  const pad = String(Math.abs(offsetHours)).padStart(2, "0");
  const parsed = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${sign}${pad}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function getSyncStatus(): Promise<SyncStatusDTO> {
  const rows = await db
    .select()
    .from(syncState)
    .where(eq(syncState.key, SYNC_KEY))
    .limit(1);
  if (rows.length === 0) {
    return {
      lastSyncedAt: null,
      status: "idle",
      message: null,
      updatedCount: 0,
    };
  }
  const r = rows[0];
  return {
    lastSyncedAt: r.lastSyncedAt.toISOString(),
    status: (r.status as SyncStatusDTO["status"]) ?? "idle",
    message: r.message,
    updatedCount: r.updatedCount,
  };
}

async function refreshEstimatedZones(): Promise<void> {
  const { hour, day } = getMadridTimeParts();
  const isWeekend = day === 0 || day === 6;
  const now = new Date();

  const estimated = await db
    .select()
    .from(parkingZones)
    .where(eq(parkingZones.dataSource, "estimated"));

  const activeReports = await db
    .select()
    .from(spotReports)
    .where(gt(spotReports.expiresAt, now));

  const deltaByZone = new Map<number, number>();
  for (const r of activeReports) {
    if (!r.zoneId) continue;
    const prev = deltaByZone.get(r.zoneId) ?? 0;
    const sign =
      r.reportType === "leaving_free" || r.reportType === "spotted_free"
        ? 1
        : -1;
    const weight = r.reportType === "zone_full" ? Math.max(3, r.spotsDelta * 2) : r.spotsDelta;
    deltaByZone.set(r.zoneId, prev + sign * weight);
  }

  for (const z of estimated) {
    let profile: number[] = [];
    try {
      profile = JSON.parse(z.hourlyProfileJson) as number[];
    } catch {
      profile = [];
    }
    const baseOcc = profile[hour] ?? 55;
    const weekendFactor =
      isWeekend && z.type === "xer_blue"
        ? 0.72
        : isWeekend && z.slug.includes("samil")
          ? 1.12
          : isWeekend && z.slug.includes("cunqueiro")
            ? 0.65
            : 1;
    // Small deterministic subtle jitter based on zone id + 10-min bucket
    const bucket = Math.floor(now.getTime() / (10 * 60_000));
    const jitter = ((z.id * 7 + bucket * 3) % 7) - 3; // -3..+3%
    const targetOcc = Math.max(
      4,
      Math.min(97, Math.round(baseOcc * weekendFactor) + jitter)
    );
    const baseAvailable = Math.round((z.totalSpots * (100 - targetOcc)) / 100);
    const reportDelta = deltaByZone.get(z.id) ?? 0;
    const nextAvailable = Math.max(
      0,
      Math.min(z.totalSpots, baseAvailable + reportDelta)
    );
    const nextOcc = Math.max(
      0,
      Math.min(
        100,
        Math.round(((z.totalSpots - nextAvailable) / z.totalSpots) * 100)
      )
    );

    await db
      .update(parkingZones)
      .set({
        availableSpots: nextAvailable,
        occupancyPct: nextOcc,
        lastUpdatedAt: now,
      })
      .where(eq(parkingZones.id, z.id));
  }
}

async function performSync(): Promise<SyncStatusDTO> {
  const now = new Date();
  let updatedCount = 0;
  let status: SyncStatusDTO["status"] = "ok";
  let message = "Sincronizado con Concello de Vigo (Open Data)";

  try {
    const res = await fetch(VIGO_OPEN_DATA_URL, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "VigoPark/1.0 (Open Data consumer)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const payload = (await res.json()) as unknown;
    if (!Array.isArray(payload)) {
      throw new Error("Formato JSON inesperado");
    }

    // Check if we should also record occupancy snapshots
    const latestSnap = await db
      .select({ recordedAt: occupancySnapshots.recordedAt })
      .from(occupancySnapshots)
      .orderBy(desc(occupancySnapshots.recordedAt))
      .limit(1);
    const shouldSnapshot =
      latestSnap.length === 0 ||
      now.getTime() - latestSnap[0].recordedAt.getTime() >
        SNAPSHOT_MIN_INTERVAL_MS;

    for (const raw of payload as VigoLiveParkingItem[]) {
      if (
        typeof raw?.id_parking !== "number" ||
        typeof raw?.plazaslibres !== "number" ||
        typeof raw?.totalplazas !== "number"
      ) {
        continue;
      }
      const total = Math.max(1, Math.round(raw.totalplazas));
      const free = Math.max(0, Math.min(total, Math.round(raw.plazaslibres)));
      const occ = Math.max(
        0,
        Math.min(100, Math.round(((total - free) / total) * 100))
      );
      const sourceTs = parseVigoMadridTimestamp(raw.fechahora);

      const updated = await db
        .update(parkingZones)
        .set({
          totalSpots: total,
          availableSpots: free,
          occupancyPct: occ,
          dataSource: "vigo_live",
          sourceTimestamp: sourceTs ?? now,
          lastUpdatedAt: now,
        })
        .where(eq(parkingZones.externalId, raw.id_parking))
        .returning({ id: parkingZones.id });

      if (updated.length > 0) {
        updatedCount++;
        if (shouldSnapshot) {
          await db.insert(occupancySnapshots).values({
            zoneId: updated[0].id,
            availableSpots: free,
            occupancyPct: occ,
            recordedAt: now,
          });
        }
      }
    }

    if (updatedCount === 0) {
      status = "fallback";
      message = "Sin cambios desde datos.vigo.org; usando caché local";
    } else {
      message = `${updatedCount} parkings actualizados desde datos.vigo.org`;
    }
  } catch (err) {
    status = "fallback";
    const reason = err instanceof Error ? err.message : "sin conexión";
    message = `Usando últimos datos guardados (${reason})`;
  }

  // Always refresh heuristic estimated zones for current Madrid hour + active reports
  try {
    await refreshEstimatedZones();
  } catch {
    // Non-fatal
  }

  await db
    .insert(syncState)
    .values({
      key: SYNC_KEY,
      lastSyncedAt: now,
      status,
      message,
      updatedCount,
    })
    .onConflictDoUpdate({
      target: syncState.key,
      set: {
        lastSyncedAt: now,
        status,
        message,
        updatedCount,
      },
    });

  return {
    lastSyncedAt: now.toISOString(),
    status,
    message,
    updatedCount,
  };
}

export async function syncVigoParkingsIfStale(
  force = false
): Promise<SyncStatusDTO> {
  const current = await getSyncStatus();
  const lastMs = current.lastSyncedAt
    ? new Date(current.lastSyncedAt).getTime()
    : 0;
  const age = Date.now() - lastMs;
  const threshold = force ? MANUAL_MIN_INTERVAL_MS : AUTO_SYNC_INTERVAL_MS;

  if (age < threshold && current.status !== "idle") {
    return current;
  }

  if (!inFlightSync) {
    inFlightSync = performSync().finally(() => {
      inFlightSync = null;
    });
  }
  return inFlightSync;
}
