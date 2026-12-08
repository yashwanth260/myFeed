export interface GeocodedAddress {
  flatNumber?: string;
  buildingName?: string;
  street: string;
  areaLocality: string;
  city: string;
  district?: string;
  state: string;
  pincode: string;
  landmark?: string;
}

/**
 * Reverse geocodes coordinates (lat, lng) to an Indian address.
 * Tries Nominatim first, then BigDataCloud, with coordinate-based fallback.
 */
const hasNonEnglishScript = (val?: string) => Boolean(val && /[^\u0000-\u024F\s.,\-\/()0-9&']/.test(val));

export async function reverseGeocodeCoordinates(
  lat: number,
  lng: number
): Promise<GeocodedAddress> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=en`,
      {
        signal: controller.signal,
        headers: { 'Accept-Language': 'en' },
      }
    );
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const city = addr.city || addr.town || addr.village || addr.state_district || addr.county || '';
      const areaLocality =
        addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || addr.city_district || city || '';
      const street = addr.road || addr.street || addr.pedestrian || addr.residential || areaLocality || 'Current Location';

      if (
        (city || areaLocality || addr.road) &&
        !hasNonEnglishScript(street) &&
        !hasNonEnglishScript(areaLocality) &&
        !hasNonEnglishScript(city)
      ) {
        return {
          flatNumber: addr.house_number || '',
          buildingName: hasNonEnglishScript(addr.building || addr.amenity) ? '' : (addr.building || addr.amenity || ''),
          street,
          areaLocality: areaLocality || street,
          city: city || areaLocality || 'Detected Location',
          district: hasNonEnglishScript(addr.state_district || addr.county) ? '' : (addr.state_district || addr.county || city || ''),
          state: hasNonEnglishScript(addr.state) ? 'Karnataka' : (addr.state || 'Karnataka'),
          pincode: (addr.postcode && addr.postcode.replace(/\D/g, '').slice(0, 6)) || '',
          landmark: addr.suburb && !hasNonEnglishScript(addr.suburb) ? `Near ${addr.suburb}` : ''
        };
      }
    }
  } catch {
    // Try secondary English reverse-geocoder
  }

  try {
    const controller2 = new AbortController();
    const timeoutId2 = setTimeout(() => controller2.abort(), 5000);
    const res2 = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      { signal: controller2.signal }
    );
    clearTimeout(timeoutId2);
    if (res2.ok) {
      const d = await res2.json();
      const city = d.city || d.locality || d.principalSubdivision || '';
      const area = d.locality || d.city || '';
      if (city || area) {
        return {
          flatNumber: '',
          buildingName: '',
          street: area || city,
          areaLocality: area || city,
          city: city || area,
          district: d.localityInfo?.administrative?.[2]?.name || city,
          state: d.principalSubdivision || 'Karnataka',
          pincode: (d.postcode && String(d.postcode).replace(/\D/g, '').slice(0, 6)) || '',
          landmark: ''
        };
      }
    }
  } catch {
    // Fallback to exact GPS coordinates label
  }

  const coordLabel = `GPS ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  return {
    flatNumber: '',
    buildingName: '',
    street: coordLabel,
    areaLocality: coordLabel,
    city: 'Current GPS Location',
    district: '',
    state: 'Karnataka',
    pincode: '',
    landmark: ''
  };
}
