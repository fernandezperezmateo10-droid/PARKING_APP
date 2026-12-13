"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import type {
  MapLayerMode,
  ParkedCarInfo,
  ParkingZoneDTO,
  SpotReportDTO,
  TrafficCameraDTO,
} from "@/lib/types";
import {
  VIGO_BOUNDS,
  VIGO_CENTER,
  VIGO_DEFAULT_ZOOM,
  getAvailabilityMeta,
  getReportTypeMeta,
  isInsideVigo,
} from "@/lib/utils";

export type MapCommand =
  | {
      type: "flyTo";
      lat: number;
      lng: number;
      zoom?: number;
      offsetSidebar?: boolean;
      nonce: number;
    }
  | { type: "zoomIn"; nonce: number }
  | { type: "zoomOut"; nonce: number }
  | { type: "reset"; nonce: number };

interface VigoMapProps {
  zones: ParkingZoneDTO[];
  reports: SpotReportDTO[];
  cameras: TrafficCameraDTO[];
  showCameras: boolean;
  showReports: boolean;
  layerMode: MapLayerMode;
  selectedZoneId: number | null;
  hoveredZoneId: number | null;
  userLocation: { lat: number; lng: number } | null;
  parkedCar: ParkedCarInfo | null;
  isPickingLocation: boolean;
  pickedLocation: { lat: number; lng: number } | null;
  command: MapCommand | null;
  onSelectZone: (zone: ParkingZoneDTO) => void;
  onSelectCamera: (camera: TrafficCameraDTO) => void;
  onSelectReport: (report: SpotReportDTO) => void;
  onPickLocation: (lat: number, lng: number) => void;
  onOutOfBoundsPick?: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getZoneGlyph(type: ParkingZoneDTO["type"]): string {
  switch (type) {
    case "xer_blue":
      return "X";
    case "free_lot":
    case "free_street":
    case "disuasorio":
      return "G";
    case "underground":
    default:
      return "P";
  }
}

export default function VigoMap({
  zones,
  reports,
  cameras,
  showCameras,
  showReports,
  layerMode,
  selectedZoneId,
  hoveredZoneId,
  userLocation,
  parkedCar,
  isPickingLocation,
  pickedLocation,
  command,
  onSelectZone,
  onSelectCamera,
  onSelectReport,
  onPickLocation,
  onOutOfBoundsPick,
}: VigoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const satLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.TileLayer | null>(null);
  const roadsOverlayRef = useRef<L.TileLayer | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);

  const polylinesGroupRef = useRef<L.LayerGroup | null>(null);
  const zonesGroupRef = useRef<L.LayerGroup | null>(null);
  const reportsGroupRef = useRef<L.LayerGroup | null>(null);
  const camerasGroupRef = useRef<L.LayerGroup | null>(null);
  const overlaysGroupRef = useRef<L.LayerGroup | null>(null);

  // Keep latest callbacks in refs so Leaflet click listeners stay fresh
  const pickingRef = useRef(isPickingLocation);
  const onPickRef = useRef(onPickLocation);
  const onOobRef = useRef(onOutOfBoundsPick);
  const onSelectZoneRef = useRef(onSelectZone);
  const onSelectCameraRef = useRef(onSelectCamera);
  const onSelectReportRef = useRef(onSelectReport);

  useEffect(() => {
    pickingRef.current = isPickingLocation;
    onPickRef.current = onPickLocation;
    onOobRef.current = onOutOfBoundsPick;
    onSelectZoneRef.current = onSelectZone;
    onSelectCameraRef.current = onSelectCamera;
    onSelectReportRef.current = onSelectReport;
  });

  // Helper to offset map center so the target sits in the visible area right of the desktop sidebar
  const getOffsetLatLng = (
    map: L.Map,
    lat: number,
    lng: number,
    zoom: number,
    offsetSidebar: boolean
  ): L.LatLngExpression => {
    if (!offsetSidebar || typeof window === "undefined" || window.innerWidth < 1024) {
      return [lat, lng];
    }
    const targetPt = map.project([lat, lng], zoom);
    // Shift map center ~190px to the left so the marker appears ~190px to the right (centered in free space)
    const shifted = L.point(targetPt.x - 190, targetPt.y);
    return map.unproject(shifted, zoom);
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const bounds = L.latLngBounds(
      [VIGO_BOUNDS.minLat, VIGO_BOUNDS.minLng],
      [VIGO_BOUNDS.maxLat, VIGO_BOUNDS.maxLng]
    );

    const map = L.map(containerRef.current, {
      center: VIGO_CENTER,
      zoom: VIGO_DEFAULT_ZOOM,
      minZoom: 12,
      maxZoom: 19,
      maxBounds: bounds,
      maxBoundsViscosity: 0.88,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: false,
    });

    // Shift initial view slightly on desktop so Vigo center sits neatly right of the floating sidebar
    if (window.innerWidth >= 1024) {
      const shifted = getOffsetLatLng(
        map,
        VIGO_CENTER[0],
        VIGO_CENTER[1],
        VIGO_DEFAULT_ZOOM,
        true
      );
      map.setView(shifted, VIGO_DEFAULT_ZOOM, { animate: false });
    }

    map.attributionControl.setPrefix(false);

    // Dedicated pane for hybrid road/label overlays (above satellite tiles, below polylines & markers)
    const labelsPane = map.createPane("vpLabelsPane");
    labelsPane.style.zIndex = "350";
    labelsPane.style.pointerEvents = "none";

    // Tile layers
    const sat = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: "Imágenes © Esri · Datos © Concello de Vigo",
      }
    );

    const roadsOverlay = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        opacity: 0.85,
        pane: "vpLabelsPane",
      }
    );

    const labels = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        opacity: 0.95,
        pane: "vpLabelsPane",
      }
    );

    const street = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: "Mapa © Esri, HERE, Garmin, OSM · Datos © Concello de Vigo",
      }
    );

    satLayerRef.current = sat;
    roadsOverlayRef.current = roadsOverlay;
    labelsLayerRef.current = labels;
    streetLayerRef.current = street;

    // Default: hybrid
    sat.addTo(map);
    roadsOverlay.addTo(map);
    labels.addTo(map);

    polylinesGroupRef.current = L.layerGroup().addTo(map);
    zonesGroupRef.current = L.layerGroup().addTo(map);
    reportsGroupRef.current = L.layerGroup().addTo(map);
    camerasGroupRef.current = L.layerGroup().addTo(map);
    overlaysGroupRef.current = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (!pickingRef.current) return;
      const { lat, lng } = e.latlng;
      if (!isInsideVigo(lat, lng)) {
        onOobRef.current?.();
        return;
      }
      onPickRef.current(lat, lng);
    });

    mapRef.current = map;

    const handleResize = () => {
      map.invalidateSize();
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Toggle picking cursor class
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const el = map.getContainer();
    if (isPickingLocation) {
      el.classList.add("vp-picking");
    } else {
      el.classList.remove("vp-picking");
    }
  }, [isPickingLocation]);

  // Switch base tile layer
  useEffect(() => {
    const map = mapRef.current;
    const sat = satLayerRef.current;
    const roads = roadsOverlayRef.current;
    const labels = labelsLayerRef.current;
    const street = streetLayerRef.current;
    if (!map || !sat || !roads || !labels || !street) return;

    const ensure = (layer: L.TileLayer, active: boolean) => {
      if (active && !map.hasLayer(layer)) layer.addTo(map);
      if (!active && map.hasLayer(layer)) map.removeLayer(layer);
    };

    if (layerMode === "hybrid") {
      ensure(street, false);
      ensure(sat, true);
      ensure(roads, true);
      ensure(labels, true);
    } else if (layerMode === "satellite") {
      ensure(street, false);
      ensure(sat, true);
      ensure(roads, false);
      ensure(labels, false);
    } else {
      ensure(sat, false);
      ensure(roads, false);
      ensure(labels, false);
      ensure(street, true);
    }
  }, [layerMode]);

  // Render parking zone polylines + pill markers
  useEffect(() => {
    const polyGroup = polylinesGroupRef.current;
    const zoneGroup = zonesGroupRef.current;
    if (!polyGroup || !zoneGroup) return;

    polyGroup.clearLayers();
    zoneGroup.clearLayers();

    for (const zone of zones) {
      const isSelected = zone.id === selectedZoneId;
      const isHovered = zone.id === hoveredZoneId;
      const avail = getAvailabilityMeta(zone.availability);
      const isLive = zone.dataSource === "vigo_live";

      // Street polyline for XER / free_street segments
      if (zone.polyline && zone.polyline.length >= 2) {
        const casing = L.polyline(zone.polyline, {
          color: "#ffffff",
          weight: isSelected ? 10 : 7,
          opacity: isSelected ? 0.95 : 0.75,
          lineCap: "round",
          lineJoin: "round",
        });
        const strokeColor =
          zone.type === "xer_blue"
            ? isSelected
              ? "#0B63F6"
              : "#0284C7"
            : avail.color;
        const line = L.polyline(zone.polyline, {
          color: strokeColor,
          weight: isSelected ? 6 : 4,
          opacity: 0.95,
          lineCap: "round",
          lineJoin: "round",
          dashArray: zone.type === "xer_blue" ? "8 6" : undefined,
        });
        line.on("click", (ev) => {
          if (pickingRef.current) return;
          L.DomEvent.stopPropagation(ev);
          onSelectZoneRef.current(zone);
        });
        casing.addTo(polyGroup);
        line.addTo(polyGroup);
      }

      const glyph = getZoneGlyph(zone.type);
      const badgeBg =
        zone.type === "xer_blue" && zone.availability === "free"
          ? "#0284C7"
          : avail.color;
      const countText = `${zone.availableSpots}`;
      const classes = [
        "vp-pin",
        isSelected ? "is-selected" : "",
        isHovered ? "is-hovered" : "",
      ]
        .filter(Boolean)
        .join(" ");

      const html = `<div class="${classes}">
        <span class="vp-pin-badge" style="background:${badgeBg}">${glyph}</span>
        ${!isLive ? '<span class="vp-pin-est">~</span>' : ""}
        <span>${countText}</span>
        ${isLive ? '<span class="vp-pin-live-dot" title="Sensor oficial en vivo"></span>' : ""}
      </div>`;

      const icon = L.divIcon({
        className: "vp-div-icon",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const zOffset = isSelected
        ? 2000
        : isHovered
          ? 1500
          : isLive
            ? 500
            : 100;

      const marker = L.marker([zone.lat, zone.lng], {
        icon,
        zIndexOffset: zOffset,
        keyboard: true,
        title: zone.name,
      });

      const tipSubtitle = isLive
        ? `${zone.availableSpots}/${zone.totalSpots} libres · En vivo`
        : `~${zone.availableSpots}/${zone.totalSpots} libres · Est.`;
      marker.bindTooltip(
        `<div>${escapeHtml(zone.name)}</div><div style="font-weight:500;color:#cbd5e1;font-size:10.5px">${escapeHtml(tipSubtitle)}</div>`,
        {
          direction: "top",
          offset: [0, -18],
          className: "vp-tooltip",
        }
      );

      marker.on("click", (ev) => {
        if (pickingRef.current) return;
        L.DomEvent.stopPropagation(ev);
        onSelectZoneRef.current(zone);
      });

      marker.addTo(zoneGroup);
    }
  }, [zones, selectedZoneId, hoveredZoneId]);

  // Render active community report beacons
  useEffect(() => {
    const group = reportsGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showReports) return;

    for (const r of reports) {
      if (!r.isActive) continue;
      const meta = getReportTypeMeta(r.reportType);
      const symbol = meta.isPositive ? `+${r.spotsDelta}` : "!";
      const wrapClass = r.zoneId ? "vp-report-wrap is-linked" : "vp-report-wrap";
      const html = `<div class="${wrapClass}">
        <span class="vp-report-ring" style="background:${meta.color}"></span>
        <span class="vp-report-core" style="background:${meta.color}">${escapeHtml(symbol)}</span>
      </div>`;

      const icon = L.divIcon({
        className: "vp-div-icon",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([r.lat, r.lng], {
        icon,
        zIndexOffset: 900,
      });

      const label = r.streetLabel || r.zoneName || "Aviso en Vigo";
      marker.bindTooltip(
        `<div>${escapeHtml(meta.label)}</div><div style="font-weight:500;color:#cbd5e1;font-size:10.5px">${escapeHtml(label)}</div>`,
        {
          direction: "top",
          offset: [0, -14],
          className: "vp-tooltip",
        }
      );

      marker.on("click", (ev) => {
        if (pickingRef.current) return;
        L.DomEvent.stopPropagation(ev);
        onSelectReportRef.current(r);
      });

      marker.addTo(group);
    }
  }, [reports, showReports]);

  // Render traffic cameras
  useEffect(() => {
    const group = camerasGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!showCameras) return;

    const camSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;

    for (const cam of cameras) {
      const icon = L.divIcon({
        className: "vp-div-icon",
        html: `<div class="vp-cam-pin">${camSvg}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([cam.lat, cam.lng], {
        icon,
        zIndexOffset: 1100,
      });

      marker.bindTooltip(
        `<div>Cámara en vivo</div><div style="font-weight:500;color:#cbd5e1;font-size:10.5px">${escapeHtml(cam.name)}</div>`,
        {
          direction: "top",
          offset: [0, -16],
          className: "vp-tooltip",
        }
      );

      marker.on("click", (ev) => {
        if (pickingRef.current) return;
        L.DomEvent.stopPropagation(ev);
        onSelectCameraRef.current(cam);
      });

      marker.addTo(group);
    }
  }, [cameras, showCameras]);

  // Render user location, parked car, and picked-location preview
  useEffect(() => {
    const group = overlaysGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (userLocation) {
      const icon = L.divIcon({
        className: "vp-div-icon",
        html: `<div class="vp-user-wrap"><span class="vp-user-ring"></span><span class="vp-user-dot"></span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([userLocation.lat, userLocation.lng], {
        icon,
        zIndexOffset: 1800,
      })
        .bindTooltip("Tu ubicación", {
          direction: "top",
          offset: [0, -12],
          className: "vp-tooltip",
        })
        .addTo(group);
    }

    if (parkedCar) {
      const carSvg = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`;
      const icon = L.divIcon({
        className: "vp-div-icon",
        html: `<div class="vp-car-pin">${carSvg}<span>Tu coche</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([parkedCar.lat, parkedCar.lng], {
        icon,
        zIndexOffset: 2200,
      })
        .bindTooltip(
          `<div>Tu coche aparcado</div><div style="font-weight:500;color:#cbd5e1;font-size:10.5px">${escapeHtml(parkedCar.label)}</div>`,
          {
            direction: "top",
            offset: [0, -14],
            className: "vp-tooltip",
          }
        )
        .addTo(group);
    }

    if (pickedLocation) {
      const icon = L.divIcon({
        className: "vp-div-icon",
        html: `<div class="vp-report-wrap"><span class="vp-report-ring" style="background:#0B63F6"></span><span class="vp-report-core" style="background:#0B63F6">+</span></div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([pickedLocation.lat, pickedLocation.lng], {
        icon,
        zIndexOffset: 2400,
      }).addTo(group);
    }
  }, [userLocation, parkedCar, pickedLocation]);

  // Execute imperative map commands
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !command) return;

    if (command.type === "flyTo") {
      const zoom = command.zoom ?? Math.max(map.getZoom(), 16);
      const target = getOffsetLatLng(
        map,
        command.lat,
        command.lng,
        zoom,
        command.offsetSidebar ?? true
      );
      map.flyTo(target, zoom, { duration: 0.75 });
    } else if (command.type === "zoomIn") {
      map.zoomIn();
    } else if (command.type === "zoomOut") {
      map.zoomOut();
    } else if (command.type === "reset") {
      const target = getOffsetLatLng(
        map,
        VIGO_CENTER[0],
        VIGO_CENTER[1],
        VIGO_DEFAULT_ZOOM,
        true
      );
      map.flyTo(target, VIGO_DEFAULT_ZOOM, { duration: 0.7 });
    }
  }, [command]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Mapa interactivo de aparcamiento en Vigo"
    />
  );
}
