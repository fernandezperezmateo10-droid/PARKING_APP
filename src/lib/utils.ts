import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  AvailabilityLevel,
  DataSource,
  ReportType,
  XerStatusDTO,
  ZoneType,
} from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Strict Vigo municipality bounds (Samil/Cunqueiro to Teis/Peinador)
export const VIGO_CENTER: [number, number] = [42.2355, -8.7198];
export const VIGO_DEFAULT_ZOOM = 15;

export function formatNumberEs(n: number): string {
  return new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(n);
}
export const VIGO_BOUNDS = {
  minLat: 42.165,
  maxLat: 42.285,
  minLng: -8.825,
  maxLng: -8.605,
} as const;

export const VIGO_NEIGHBORHOODS: {
  id: string;
  label: string;
  center: [number, number];
  zoom: number;
}[] = [
  { id: "all", label: "Todo Vigo", center: [42.2325, -8.722], zoom: 14 },
  { id: "Centro", label: "Centro", center: [42.2368, -8.7195], zoom: 15 },
  { id: "Casco Vello", label: "Casco Vello", center: [42.2392, -8.7258], zoom: 15 },
  { id: "Areal", label: "Areal", center: [42.2394, -8.7165], zoom: 16 },
  { id: "Vialia", label: "Vialia", center: [42.2345, -8.7118], zoom: 15 },
  { id: "Gran Vía", label: "Gran Vía", center: [42.2316, -8.7195], zoom: 15 },
  { id: "As Travesas", label: "As Travesas", center: [42.2242, -8.7315], zoom: 15 },
  { id: "O Calvario", label: "O Calvario", center: [42.2322, -8.7052], zoom: 15 },
  { id: "Samil", label: "Samil", center: [42.2155, -8.7735], zoom: 15 },
  { id: "Bouzas", label: "Bouzas", center: [42.2285, -8.7518], zoom: 15 },
  { id: "Balaídos", label: "Balaídos", center: [42.2128, -8.7375], zoom: 15 },
  { id: "Coia", label: "Coia / Navia", center: [42.2155, -8.7525], zoom: 14 },
  { id: "Teis", label: "Teis", center: [42.2545, -8.697], zoom: 14 },
  { id: "Cunqueiro", label: "Cunqueiro", center: [42.1904, -8.7195], zoom: 15 },
  { id: "Peinador", label: "Aeropuerto", center: [42.2254, -8.633], zoom: 15 },
];

export function isInsideVigo(lat: number, lng: number): boolean {
  return (
    lat >= VIGO_BOUNDS.minLat &&
    lat <= VIGO_BOUNDS.maxLat &&
    lng >= VIGO_BOUNDS.minLng &&
    lng <= VIGO_BOUNDS.maxLng
  );
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters == null || Number.isNaN(meters)) return "";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
}

export function formatPrice(
  pricePerHour: number,
  type: ZoneType,
  xerActive?: boolean
): string {
  if (type === "xer_blue" && xerActive === false) {
    return "Gratis ahora";
  }
  if (pricePerHour <= 0) return "Gratis";
  return `${pricePerHour.toFixed(2).replace(".", ",")} €/h`;
}

export function getAvailabilityLevel(
  availableSpots: number,
  totalSpots: number
): AvailabilityLevel {
  if (totalSpots <= 0 || availableSpots <= 0) return "full";
  const ratio = availableSpots / totalSpots;
  if (ratio > 0.28 || availableSpots >= 60) return "free";
  if (ratio >= 0.1 || availableSpots >= 12) return "limited";
  return "full";
}

export function getAvailabilityMeta(level: AvailabilityLevel): {
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  barClass: string;
  dotClass: string;
} {
  switch (level) {
    case "free":
      return {
        label: "Libre",
        color: "#059669",
        bgClass: "bg-emerald-50",
        textClass: "text-emerald-700",
        borderClass: "border-emerald-200",
        barClass: "bg-emerald-500",
        dotClass: "bg-emerald-500",
      };
    case "limited":
      return {
        label: "Pocas plazas",
        color: "#D97706",
        bgClass: "bg-amber-50",
        textClass: "text-amber-700",
        borderClass: "border-amber-200",
        barClass: "bg-amber-500",
        dotClass: "bg-amber-500",
      };
    case "full":
      return {
        label: "Casi lleno",
        color: "#DC2626",
        bgClass: "bg-rose-50",
        textClass: "text-rose-700",
        borderClass: "border-rose-200",
        barClass: "bg-rose-500",
        dotClass: "bg-rose-500",
      };
  }
}

export function getZoneTypeMeta(type: ZoneType): {
  label: string;
  shortLabel: string;
  image: string;
  badgeClass: string;
} {
  switch (type) {
    case "underground":
      return {
        label: "Parking subterráneo",
        shortLabel: "Subterráneo",
        image: "/images/parking-subterraneo.jpg",
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
      };
    case "xer_blue":
      return {
        label: "Zona XER (Azul)",
        shortLabel: "Zona XER",
        image: "/images/zona-xer-vigo.jpg",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
      };
    case "disuasorio":
      return {
        label: "Disuasorio gratuito",
        shortLabel: "Disuasorio",
        image: "/images/parking-samil-gratis.jpg",
        badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
      };
    case "free_street":
      return {
        label: "Calle gratuita",
        shortLabel: "Calle gratis",
        image: "/images/zona-xer-vigo.jpg",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
    case "free_lot":
    default:
      return {
        label: "Aparcamiento gratuito",
        shortLabel: "Gratis",
        image: "/images/parking-samil-gratis.jpg",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      };
  }
}

export function getDataSourceLabel(source: DataSource): string {
  switch (source) {
    case "vigo_live":
      return "Sensor oficial";
    case "community":
      return "Comunidad";
    case "estimated":
    default:
      return "Estimación";
  }
}

export function getReportTypeMeta(type: ReportType): {
  label: string;
  shortLabel: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  isPositive: boolean;
} {
  switch (type) {
    case "leaving_free":
      return {
        label: "Dejo plaza libre",
        shortLabel: "Plaza libre",
        color: "#059669",
        bgClass: "bg-emerald-50",
        textClass: "text-emerald-700",
        borderClass: "border-emerald-200",
        isPositive: true,
      };
    case "spotted_free":
      return {
        label: "Hueco libre visto",
        shortLabel: "Hueco visto",
        color: "#0D9488",
        bgClass: "bg-teal-50",
        textClass: "text-teal-700",
        borderClass: "border-teal-200",
        isPositive: true,
      };
    case "just_parked":
      return {
        label: "Acabo de aparcar",
        shortLabel: "Ocupada",
        color: "#D97706",
        bgClass: "bg-amber-50",
        textClass: "text-amber-700",
        borderClass: "border-amber-200",
        isPositive: false,
      };
    case "zone_full":
      return {
        label: "Zona completa",
        shortLabel: "Sin hueco",
        color: "#DC2626",
        bgClass: "bg-rose-50",
        textClass: "text-rose-700",
        borderClass: "border-rose-200",
        isPositive: false,
      };
  }
}

export function getMadridTimeParts(date: Date = new Date()): {
  hour: number;
  minute: number;
  day: number; // 0 Sun .. 6 Sat
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Madrid",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "12";
  const minStr = parts.find((p) => p.type === "minute")?.value ?? "00";
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const hour = Number.parseInt(hourStr, 10) % 24;
  const minute = Number.parseInt(minStr, 10);
  return { hour, minute, day: dayMap[weekday] ?? 1 };
}

/**
 * Vigo XER (Zona Azul) official schedule:
 * Monday–Friday: 09:00–14:00 and 16:00–20:00 (max 2h).
 * Free outside those hours, weekends, and holidays.
 */
export function getXerStatus(date: Date = new Date()): XerStatusDTO {
  const { hour, minute, day } = getMadridTimeParts(date);
  const isWeekday = day >= 1 && day <= 5;
  const totalMin = hour * 60 + minute;
  const morningActive = totalMin >= 9 * 60 && totalMin < 14 * 60;
  const afternoonActive = totalMin >= 16 * 60 && totalMin < 20 * 60;

  if (isWeekday && morningActive) {
    return {
      isActive: true,
      label: "XER activa",
      detail: "De pago hasta las 14:00 (máx. 2 h)",
      madridHour: hour,
      madridMinute: minute,
      madridDay: day,
    };
  }
  if (isWeekday && afternoonActive) {
    return {
      isActive: true,
      label: "XER activa",
      detail: "De pago hasta las 20:00 (máx. 2 h)",
      madridHour: hour,
      madridMinute: minute,
      madridDay: day,
    };
  }
  if (isWeekday && totalMin >= 14 * 60 && totalMin < 16 * 60) {
    return {
      isActive: false,
      label: "XER gratis ahora",
      detail: "Pausa de mediodía · Vuelve a las 16:00",
      madridHour: hour,
      madridMinute: minute,
      madridDay: day,
    };
  }
  return {
    isActive: false,
    label: "XER gratis ahora",
    detail: isWeekday
      ? "Fuera de horario (L–V 9–14 y 16–20 h)"
      : "Fin de semana · Aparcamiento gratuito",
    madridHour: hour,
    madridMinute: minute,
    madridDay: day,
  };
}

export function formatRelativeTime(iso: string | Date | null | undefined): string {
  if (!iso) return "Sin datos";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 45) return "Ahora mismo";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Hace ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  return `Hace ${diffDay} d`;
}

export function formatMinutesRemaining(expiresIso: string): string {
  const diffMin = Math.ceil(
    (new Date(expiresIso).getTime() - Date.now()) / 60000
  );
  if (diffMin <= 0) return "Caducado";
  return `Vigente ${diffMin} min`;
}

export function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function computeConfidence(
  source: DataSource,
  lastUpdatedAt: Date | string,
  recentReportsCount: number
): number {
  const ageMin = Math.max(
    0,
    (Date.now() - new Date(lastUpdatedAt).getTime()) / 60000
  );
  if (source === "vigo_live") {
    if (ageMin <= 10) return 98;
    if (ageMin <= 30) return 92;
    return 80;
  }
  const base = 68;
  const bonus = Math.min(22, recentReportsCount * 8);
  return Math.min(92, base + bonus);
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}&travelmode=driving`;
}
