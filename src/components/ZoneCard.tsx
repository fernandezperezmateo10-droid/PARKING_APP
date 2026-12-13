"use client";

import {
  Accessibility,
  MessageSquare,
  Radio,
  Star,
  Zap,
} from "lucide-react";
import type { ParkingZoneDTO } from "@/lib/types";
import {
  cn,
  formatDistance,
  formatPrice,
  formatRelativeTime,
  getAvailabilityMeta,
  getZoneTypeMeta,
} from "@/lib/utils";

interface ZoneCardProps {
  zone: ParkingZoneDTO;
  isSelected: boolean;
  xerActive: boolean;
  onSelect: (zone: ParkingZoneDTO) => void;
  onHover: (zoneId: number | null) => void;
  onToggleFavorite: (zone: ParkingZoneDTO) => void;
}

export function ZoneCard({
  zone,
  isSelected,
  xerActive,
  onSelect,
  onHover,
  onToggleFavorite,
}: ZoneCardProps) {
  const avail = getAvailabilityMeta(zone.availability);
  const typeMeta = getZoneTypeMeta(zone.type);
  const isLive = zone.dataSource === "vigo_live";
  const priceText = formatPrice(zone.pricePerHour, zone.type, xerActive);
  const freePct = Math.max(
    0,
    Math.min(100, Math.round((zone.availableSpots / Math.max(1, zone.totalSpots)) * 100))
  );

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(zone)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(zone);
        }
      }}
      onMouseEnter={() => onHover(zone.id)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        "group relative rounded-xl border p-3.5 transition-all cursor-pointer text-left",
        isSelected
          ? "bg-blue-50/70 border-blue-400 shadow-sm ring-1 ring-blue-300/60"
          : "bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-[0_4px_16px_-4px_rgba(15,23,42,0.1)]"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[13.5px] font-bold text-slate-900 truncate leading-snug">
              {zone.name}
            </h3>
            <button
              type="button"
              aria-label={
                zone.isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"
              }
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(zone);
              }}
              className={cn(
                "p-0.5 rounded-md transition-colors shrink-0",
                zone.isFavorite
                  ? "text-amber-500 hover:text-amber-600"
                  : "text-slate-300 hover:text-amber-400 opacity-70 group-hover:opacity-100"
              )}
            >
              <Star
                className="w-3.5 h-3.5"
                fill={zone.isFavorite ? "currentColor" : "none"}
              />
            </button>
          </div>

          <p className="text-[11.5px] text-slate-500 truncate mt-0.5">
            {zone.neighborhood}
            {zone.distanceMeters != null && (
              <span className="tabular-nums">
                {" "}
                · {formatDistance(zone.distanceMeters)}
              </span>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {isLive ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/90 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700">
                <Radio className="w-2.5 h-2.5" />
                En vivo
              </span>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                  typeMeta.badgeClass
                )}
              >
                {typeMeta.shortLabel}
              </span>
            )}

            <span
              className={cn(
                "text-[11px] font-semibold tabular-nums",
                priceText.startsWith("Gratis")
                  ? "text-emerald-700"
                  : "text-slate-600"
              )}
            >
              {priceText}
            </span>

            {zone.hasEv && (
              <span
                title="Carga eléctrica"
                className="inline-flex items-center text-sky-600"
              >
                <Zap className="w-3 h-3" />
              </span>
            )}
            {zone.hasPmr && (
              <span
                title="Plazas PMR"
                className="inline-flex items-center text-slate-400"
              >
                <Accessibility className="w-3 h-3" />
              </span>
            )}
            {zone.recentReportsCount > 0 && (
              <span
                title="Avisos activos de conductores"
                className="inline-flex items-center gap-0.5 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 tabular-nums"
              >
                <MessageSquare className="w-2.5 h-2.5" />
                {zone.recentReportsCount}
              </span>
            )}
          </div>
        </div>

        {/* Right-aligned free spots counter */}
        <div className="text-right shrink-0">
          <div
            className={cn(
              "text-[22px] font-extrabold leading-none tabular-nums tracking-tight",
              avail.textClass
            )}
          >
            {!isLive && (
              <span className="text-[13px] font-semibold opacity-70 mr-0.5">
                ~
              </span>
            )}
            {zone.availableSpots}
          </div>
          <div className="text-[10.5px] text-slate-400 font-medium tabular-nums mt-0.5">
            de {zone.totalSpots}
          </div>
          <div
            className={cn(
              "inline-flex items-center gap-1 text-[10px] font-semibold mt-1",
              avail.textClass
            )}
          >
            <span className={cn("w-1.5 h-1.5 rounded-full", avail.dotClass)} />
            {avail.label}
          </div>
        </div>
      </div>

      {/* Occupancy progress bar + freshness */}
      <div className="mt-2.5 flex items-center gap-2.5">
        <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={cn("h-full rounded-full transition-all duration-500", avail.barClass)}
            style={{ width: `${Math.max(4, freePct)}%` }}
          />
        </div>
        <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
          {isLive
            ? formatRelativeTime(zone.sourceTimestamp ?? zone.lastUpdatedAt)
            : `Est. ${zone.confidencePct}%`}
        </span>
      </div>
    </div>
  );
}
