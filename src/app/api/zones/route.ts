import { NextRequest, NextResponse } from "next/server";
import { eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { parkingZones, spotReports, userFavorites } from "@/db/schema";
import { ensureSeeded } from "@/db/seed-data";
import { mapZoneToDTO } from "@/lib/mappers";
import type { ZonesResponseDTO } from "@/lib/types";
import {
  VIGO_CENTER,
  getXerStatus,
  isInsideVigo,
  normalizeText,
} from "@/lib/utils";
import { syncVigoParkingsIfStale } from "@/lib/vigo-sync";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const sync = await syncVigoParkingsIfStale(false);

    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() ?? "";
    const typeFilter = sp.get("type")?.trim() ?? "all";
    const neighborhood = sp.get("neighborhood")?.trim() ?? "all";
    const onlyLive = sp.get("onlyLive") === "true";
    const onlyFree = sp.get("onlyFree") === "true";
    const hasEv = sp.get("hasEv") === "true";
    const hasPmr = sp.get("hasPmr") === "true";
    const onlyAvailable = sp.get("onlyAvailable") === "true";
    const favoritesOnly = sp.get("favoritesOnly") === "true";
    const clientId = sp.get("clientId")?.trim() ?? "";
    const sort = sp.get("sort")?.trim() ?? "smart";

    const latParam = sp.get("lat");
    const lngParam = sp.get("lng");
    const parsedLat = latParam ? Number.parseFloat(latParam) : NaN;
    const parsedLng = lngParam ? Number.parseFloat(lngParam) : NaN;
    const hasValidRef =
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      isInsideVigo(parsedLat, parsedLng);
    const refLat = hasValidRef ? parsedLat : VIGO_CENTER[0];
    const refLng = hasValidRef ? parsedLng : VIGO_CENTER[1];

    const now = new Date();
    const xerStatus = getXerStatus(now);

    const [allZones, activeReports, favRows] = await Promise.all([
      db.select().from(parkingZones),
      db
        .select({ zoneId: spotReports.zoneId })
        .from(spotReports)
        .where(gt(spotReports.expiresAt, now)),
      clientId && /^[a-zA-Z0-9_-]{8,64}$/.test(clientId)
        ? db
            .select({ zoneId: userFavorites.zoneId })
            .from(userFavorites)
            .where(eq(userFavorites.clientId, clientId))
        : Promise.resolve([]),
    ]);

    const reportCountByZone = new Map<number, number>();
    for (const r of activeReports) {
      if (r.zoneId != null) {
        reportCountByZone.set(
          r.zoneId,
          (reportCountByZone.get(r.zoneId) ?? 0) + 1
        );
      }
    }
    const favSet = new Set(favRows.map((f) => f.zoneId));

    const mappedAll = allZones.map((row) =>
      mapZoneToDTO(row, {
        refLat,
        refLng,
        isFavorite: favSet.has(row.id),
        recentReportsCount: reportCountByZone.get(row.id) ?? 0,
      })
    );

    const qNorm = normalizeText(q);
    const filtered = mappedAll.filter((z) => {
      if (qNorm) {
        const hay = normalizeText(
          `${z.name} ${z.neighborhood} ${z.address} ${z.priceNote ?? ""}`
        );
        if (!hay.includes(qNorm)) return false;
      }
      if (typeFilter && typeFilter !== "all") {
        if (typeFilter === "free") {
          const isFreeNow =
            z.pricePerHour === 0 ||
            (z.type === "xer_blue" && !xerStatus.isActive);
          if (!isFreeNow) return false;
        } else if (typeFilter === "free_always") {
          if (
            z.type !== "free_lot" &&
            z.type !== "free_street" &&
            z.type !== "disuasorio"
          ) {
            return false;
          }
        } else if (z.type !== typeFilter) {
          return false;
        }
      }
      if (neighborhood && neighborhood !== "all") {
        if (normalizeText(z.neighborhood) !== normalizeText(neighborhood)) {
          return false;
        }
      }
      if (onlyLive && z.dataSource !== "vigo_live") return false;
      if (onlyFree) {
        const isFreeNow =
          z.pricePerHour === 0 ||
          (z.type === "xer_blue" && !xerStatus.isActive);
        if (!isFreeNow) return false;
      }
      if (hasEv && !z.hasEv) return false;
      if (hasPmr && !z.hasPmr) return false;
      if (onlyAvailable && z.availableSpots <= 0) return false;
      if (favoritesOnly && !z.isFavorite) return false;
      return true;
    });

    filtered.sort((a, b) => {
      switch (sort) {
        case "available":
          return b.availableSpots - a.availableSpots;
        case "price": {
          const pa =
            a.type === "xer_blue" && !xerStatus.isActive ? 0 : a.pricePerHour;
          const pb =
            b.type === "xer_blue" && !xerStatus.isActive ? 0 : b.pricePerHour;
          return pa - pb || (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
        }
        case "name":
          return a.name.localeCompare(b.name, "es");
        case "distance":
          return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
        case "smart":
        default: {
          // Prioritize live official sensors & proximity, keeping favorites crisp
          const liveA = a.dataSource === "vigo_live" ? 0 : 1;
          const liveB = b.dataSource === "vigo_live" ? 0 : 1;
          if (hasValidRef) {
            return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
          }
          if (liveA !== liveB) return liveA - liveB;
          return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
        }
      }
    });

    const summary = {
      totalZones: filtered.length,
      totalAvailable: filtered.reduce((acc, z) => acc + z.availableSpots, 0),
      totalCapacity: filtered.reduce((acc, z) => acc + z.totalSpots, 0),
      liveZonesCount: mappedAll.filter((z) => z.dataSource === "vigo_live")
        .length,
      freeZonesCount: mappedAll.filter(
        (z) =>
          z.type === "free_lot" ||
          z.type === "free_street" ||
          z.type === "disuasorio"
      ).length,
      activeReportsCount: activeReports.length,
    };

    const body: ZonesResponseDTO = {
      zones: filtered,
      summary,
      sync,
      xerStatus,
      serverTime: now.toISOString(),
    };

    return NextResponse.json(body);
  } catch (err) {
    console.error("[GET /api/zones]", err);
    return NextResponse.json(
      { error: "No se pudieron cargar las zonas de aparcamiento de Vigo." },
      { status: 500 }
    );
  }
}
