import type {
  ParkingZoneRow,
  SpotReportRow,
  TrafficCameraRow,
} from "@/db/schema";
import type {
  DataSource,
  ParkingZoneDTO,
  ReportType,
  SpotReportDTO,
  TrafficCameraDTO,
  ZoneType,
} from "./types";
import {
  computeConfidence,
  getAvailabilityLevel,
  haversineMeters,
} from "./utils";

export function mapZoneToDTO(
  row: ParkingZoneRow,
  opts: {
    refLat?: number | null;
    refLng?: number | null;
    isFavorite?: boolean;
    recentReportsCount?: number;
  } = {}
): ParkingZoneDTO {
  let polyline: [number, number][] | null = null;
  if (row.polylineJson) {
    try {
      const parsed = JSON.parse(row.polylineJson) as unknown;
      if (Array.isArray(parsed)) {
        polyline = parsed as [number, number][];
      }
    } catch {
      polyline = null;
    }
  }

  let hourlyProfile: number[] = Array.from({ length: 24 }, () => 50);
  try {
    const parsed = JSON.parse(row.hourlyProfileJson) as unknown;
    if (Array.isArray(parsed) && parsed.length === 24) {
      hourlyProfile = parsed.map((n) => Number(n) || 0);
    }
  } catch {
    // keep default
  }

  const distanceMeters =
    opts.refLat != null && opts.refLng != null
      ? haversineMeters(opts.refLat, opts.refLng, row.lat, row.lng)
      : null;

  const recentReportsCount = opts.recentReportsCount ?? 0;
  const dataSource = row.dataSource as DataSource;
  const type = row.type as ZoneType;

  return {
    id: row.id,
    slug: row.slug,
    externalId: row.externalId,
    name: row.name,
    neighborhood: row.neighborhood,
    address: row.address,
    type,
    dataSource,
    lat: row.lat,
    lng: row.lng,
    polyline,
    totalSpots: row.totalSpots,
    availableSpots: row.availableSpots,
    occupancyPct: row.occupancyPct,
    availability: getAvailabilityLevel(row.availableSpots, row.totalSpots),
    pricePerHour: row.pricePerHour,
    priceNote: row.priceNote,
    schedule: row.schedule,
    maxHeightM: row.maxHeightM,
    hasEv: row.hasEv,
    hasPmr: row.hasPmr,
    is24h: row.is24h,
    phone: row.phone,
    website: row.website,
    hourlyProfile,
    sourceTimestamp: row.sourceTimestamp
      ? row.sourceTimestamp.toISOString()
      : null,
    lastUpdatedAt: row.lastUpdatedAt.toISOString(),
    distanceMeters,
    isFavorite: Boolean(opts.isFavorite),
    recentReportsCount,
    confidencePct: computeConfidence(
      dataSource,
      row.sourceTimestamp ?? row.lastUpdatedAt,
      recentReportsCount
    ),
  };
}

export function mapReportToDTO(
  row: SpotReportRow,
  zoneName: string | null = null
): SpotReportDTO {
  return {
    id: row.id,
    zoneId: row.zoneId,
    zoneName,
    reportType: row.reportType as ReportType,
    spotsDelta: row.spotsDelta,
    lat: row.lat,
    lng: row.lng,
    streetLabel: row.streetLabel,
    note: row.note,
    reporterAlias: row.reporterAlias,
    confirmations: row.confirmations,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    isActive: row.expiresAt.getTime() > Date.now(),
  };
}

export function mapCameraToDTO(
  row: TrafficCameraRow,
  refLat?: number,
  refLng?: number
): TrafficCameraDTO {
  return {
    id: row.id,
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    imageUrl: `/api/cameras/${encodeURIComponent(row.id)}/image`,
    distanceMeters:
      refLat != null && refLng != null
        ? haversineMeters(refLat, refLng, row.lat, row.lng)
        : undefined,
  };
}
