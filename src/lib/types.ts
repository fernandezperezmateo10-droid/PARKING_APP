export type ZoneType =
  | "underground"
  | "xer_blue"
  | "free_lot"
  | "free_street"
  | "disuasorio";

export type DataSource = "vigo_live" | "estimated" | "community";

export type AvailabilityLevel = "free" | "limited" | "full";

export type ReportType =
  | "leaving_free"
  | "spotted_free"
  | "just_parked"
  | "zone_full";

export type MapLayerMode = "hybrid" | "satellite" | "street";

export interface ParkingZoneDTO {
  id: number;
  slug: string;
  externalId: number | null;
  name: string;
  neighborhood: string;
  address: string;
  type: ZoneType;
  dataSource: DataSource;
  lat: number;
  lng: number;
  polyline: [number, number][] | null;
  totalSpots: number;
  availableSpots: number;
  occupancyPct: number;
  availability: AvailabilityLevel;
  pricePerHour: number;
  priceNote: string | null;
  schedule: string;
  maxHeightM: number | null;
  hasEv: boolean;
  hasPmr: boolean;
  is24h: boolean;
  phone: string | null;
  website: string | null;
  hourlyProfile: number[];
  sourceTimestamp: string | null;
  lastUpdatedAt: string;
  distanceMeters: number | null;
  isFavorite: boolean;
  recentReportsCount: number;
  confidencePct: number;
}

export interface SpotReportDTO {
  id: number;
  zoneId: number | null;
  zoneName: string | null;
  reportType: ReportType;
  spotsDelta: number;
  lat: number;
  lng: number;
  streetLabel: string | null;
  note: string | null;
  reporterAlias: string;
  confirmations: number;
  createdAt: string;
  expiresAt: string;
  isActive: boolean;
}

export interface TrafficCameraDTO {
  id: string;
  name: string;
  lat: number;
  lng: number;
  imageUrl: string;
  distanceMeters?: number;
}

export interface SyncStatusDTO {
  lastSyncedAt: string | null;
  status: "ok" | "fallback" | "error" | "idle";
  message: string | null;
  updatedCount: number;
}

export interface XerStatusDTO {
  isActive: boolean;
  label: string;
  detail: string;
  madridHour: number;
  madridMinute: number;
  madridDay: number; // 0 Sun .. 6 Sat
}

export interface ZonesSummaryDTO {
  totalZones: number;
  totalAvailable: number;
  totalCapacity: number;
  liveZonesCount: number;
  freeZonesCount: number;
  activeReportsCount: number;
}

export interface ZonesResponseDTO {
  zones: ParkingZoneDTO[];
  summary: ZonesSummaryDTO;
  sync: SyncStatusDTO;
  xerStatus: XerStatusDTO;
  serverTime: string;
}

export interface ZoneDetailResponseDTO {
  zone: ParkingZoneDTO;
  reports: SpotReportDTO[];
  nearbyCameras: TrafficCameraDTO[];
  xerStatus: XerStatusDTO;
  currentMadridHour: number;
}

export interface ParkedCarInfo {
  lat: number;
  lng: number;
  label: string;
  zoneId: number | null;
  isXer: boolean;
  note: string;
  savedAt: string; // ISO
}
