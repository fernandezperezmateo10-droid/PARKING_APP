import {
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const parkingZones = pgTable(
  "parking_zones",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    externalId: integer("external_id").unique(),
    name: varchar("name", { length: 160 }).notNull(),
    neighborhood: varchar("neighborhood", { length: 80 }).notNull(),
    address: varchar("address", { length: 200 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(), // underground | xer_blue | free_lot | free_street | disuasorio
    dataSource: varchar("data_source", { length: 32 }).notNull(), // vigo_live | estimated | community
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    polylineJson: text("polyline_json"),
    totalSpots: integer("total_spots").notNull(),
    availableSpots: integer("available_spots").notNull(),
    occupancyPct: integer("occupancy_pct").notNull().default(50),
    pricePerHour: doublePrecision("price_per_hour").notNull().default(0),
    priceNote: varchar("price_note", { length: 160 }),
    schedule: varchar("schedule", { length: 160 }).notNull().default("24 horas"),
    maxHeightM: doublePrecision("max_height_m"),
    hasEv: boolean("has_ev").notNull().default(false),
    hasPmr: boolean("has_pmr").notNull().default(true),
    is24h: boolean("is_24h").notNull().default(true),
    phone: varchar("phone", { length: 32 }),
    website: varchar("website", { length: 255 }),
    hourlyProfileJson: text("hourly_profile_json").notNull(),
    sourceTimestamp: timestamp("source_timestamp", { withTimezone: true }),
    lastUpdatedAt: timestamp("last_updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("parking_zones_type_idx").on(table.type),
    index("parking_zones_neighborhood_idx").on(table.neighborhood),
  ]
);

export const spotReports = pgTable(
  "spot_reports",
  {
    id: serial("id").primaryKey(),
    zoneId: integer("zone_id").references(() => parkingZones.id, {
      onDelete: "set null",
    }),
    reportType: varchar("report_type", { length: 24 }).notNull(), // leaving_free | spotted_free | just_parked | zone_full
    spotsDelta: integer("spots_delta").notNull().default(1),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    streetLabel: varchar("street_label", { length: 160 }),
    note: varchar("note", { length: 240 }),
    reporterAlias: varchar("reporter_alias", { length: 60 })
      .notNull()
      .default("Conductor/a"),
    confirmations: integer("confirmations").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("spot_reports_zone_idx").on(table.zoneId),
    index("spot_reports_expires_idx").on(table.expiresAt),
  ]
);

export const trafficCameras = pgTable("traffic_cameras", {
  id: varchar("id", { length: 16 }).primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  sourceUrl: varchar("source_url", { length: 255 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const occupancySnapshots = pgTable(
  "occupancy_snapshots",
  {
    id: serial("id").primaryKey(),
    zoneId: integer("zone_id")
      .notNull()
      .references(() => parkingZones.id, { onDelete: "cascade" }),
    availableSpots: integer("available_spots").notNull(),
    occupancyPct: integer("occupancy_pct").notNull(),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("occupancy_snapshots_zone_time_idx").on(
      table.zoneId,
      table.recordedAt
    ),
  ]
);

export const userFavorites = pgTable(
  "user_favorites",
  {
    id: serial("id").primaryKey(),
    clientId: varchar("client_id", { length: 64 }).notNull(),
    zoneId: integer("zone_id")
      .notNull()
      .references(() => parkingZones.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("user_favorites_client_zone_uidx").on(
      table.clientId,
      table.zoneId
    ),
  ]
);

export const syncState = pgTable("sync_state", {
  key: varchar("key", { length: 64 }).primaryKey(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }).notNull(),
  status: varchar("status", { length: 24 }).notNull(), // ok | fallback | error
  message: varchar("message", { length: 255 }),
  updatedCount: integer("updated_count").notNull().default(0),
});

export type ParkingZoneRow = typeof parkingZones.$inferSelect;
export type SpotReportRow = typeof spotReports.$inferSelect;
export type TrafficCameraRow = typeof trafficCameras.$inferSelect;
