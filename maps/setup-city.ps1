# Prepares self-hosted OSRM routing data for Karnataka / South India
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path "$PSScriptRoot/data/osrm" | Out-Null

$pbfPath = "$PSScriptRoot/data/osrm/region.osm.pbf"
if (-not (Test-Path $pbfPath)) {
  Write-Host "Downloading Southern India OSM extract from Geofabrik..."
  Invoke-WebRequest -Uri "https://download.geofabrik.de/asia/india/southern-zone-latest.osm.pbf" -OutFile $pbfPath
}

Write-Host "Extracting OSRM road graph..."
docker run --rm -t -v "$PSScriptRoot/data/osrm:/data" ghcr.io/project-osrm/osrm-backend osrm-extract -p /opt/car.lua /data/region.osm.pbf
docker run --rm -t -v "$PSScriptRoot/data/osrm:/data" ghcr.io/project-osrm/osrm-backend osrm-partition /data/region.osrm
docker run --rm -t -v "$PSScriptRoot/data/osrm:/data" ghcr.io/project-osrm/osrm-backend osrm-customize /data/region.osrm

Write-Host "Starting Feedo Maps Docker stack..."
docker compose -f "$PSScriptRoot/docker-compose.maps.yml" up -d
Write-Host "Feedo Maps self-hosted OSRM (port 5000) & Photon (port 2322) are live!"
