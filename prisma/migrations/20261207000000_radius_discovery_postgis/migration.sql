-- Enable PostGIS extension for spatial geography queries
CREATE EXTENSION IF NOT EXISTS postgis;

-- Add optional per-vendor custom radius override (NULL -> fall back to category default)
ALTER TABLE "Restaurant"
  ADD COLUMN IF NOT EXISTS "customRadiusKm" DOUBLE PRECISION;

-- Add PostGIS GEOGRAPHY(Point, 4326) column + GiST index for fast ST_DWithin queries
ALTER TABLE "Restaurant"
  ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);

UPDATE "Restaurant"
SET "location" = ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography
WHERE "location" IS NULL
  AND "latitude" IS NOT NULL
  AND "longitude" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Restaurant_location_gist_idx"
  ON "Restaurant" USING GIST ("location");

-- Keep Restaurant.location automatically synced on INSERT / UPDATE
CREATE OR REPLACE FUNCTION sync_restaurant_location_geography()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."latitude" IS NOT NULL AND NEW."longitude" IS NOT NULL THEN
    NEW."location" = ST_SetSRID(ST_MakePoint(NEW."longitude", NEW."latitude"), 4326)::geography;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_restaurant_location ON "Restaurant";
CREATE TRIGGER trg_sync_restaurant_location
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "Restaurant"
  FOR EACH ROW
  EXECUTE FUNCTION sync_restaurant_location_geography();

-- Add dynamic radius_multiplier (e.g., 0.7 during heavy rain / peak rush) on PlatformConfig
ALTER TABLE "PlatformConfig"
  ADD COLUMN IF NOT EXISTS "radiusMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0;

-- DemandLog table for logging out-of-range ("Ghost" discovery) coordinates
CREATE TABLE IF NOT EXISTS "DemandLog" (
  "id" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "vertical" TEXT NOT NULL DEFAULT 'ALL',
  "reason" TEXT NOT NULL DEFAULT 'OUT_OF_RANGE',
  "userId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DemandLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DemandLog_vertical_createdAt_idx" ON "DemandLog" ("vertical", "createdAt");
CREATE INDEX IF NOT EXISTS "DemandLog_lat_lng_idx" ON "DemandLog" ("latitude", "longitude");
