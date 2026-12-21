function foldPlace(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

async function readJson(url, fetcher, hops = 0) {
  const response = await fetcher(url, {
    signal: AbortSignal.timeout(8500),
    redirect: 'manual',
    headers: { 'User-Agent': 'Cuisine (chefbuddy-gamma.vercel.app)', Accept: 'application/geo+json' },
  });
  if ([301, 302, 303, 307, 308].includes(response.status) && hops < 2) {
    const next = new URL(response.headers.get('location') || '', url).toString();
    if (!/^https:\/\/(?:api\.weather\.gov|geocoding-api\.open-meteo\.com|api\.zippopotam\.us)\//.test(next)) throw new Error('Weather lookup unavailable.');
    return readJson(next, fetcher, hops + 1);
  }
  if (!response.ok) throw new Error('Weather lookup unavailable.');
  return response.json();
}

async function forecastAt(latitude, longitude, placeName, tomorrow, fetcher, now, hour) {
  const point = (await readJson('https://api.weather.gov/points/' + Number(latitude) + ',' + Number(longitude), fetcher)).properties;
  const url = tomorrow && hour == null ? point?.forecast : point?.forecastHourly;
  if (!/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]+\/\d+,\d+\/forecast(?:\/hourly)?$/.test(url || '')) throw new Error('Forecast unavailable.');
  const periods = (await readJson(url, fetcher)).properties?.periods;
  const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: point.timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const day = new Date(localDay.format(now) + 'T12:00:00Z');
  if (tomorrow) day.setUTCDate(day.getUTCDate() + 1);
  const date = day.toISOString().slice(0, 10);
  const hourStart = hour == null ? '' : `${date}T${String(hour).padStart(2, '0')}:00`;
  const period = periods?.find(p => hourStart
    ? p.startTime.startsWith(hourStart) && Date.parse(p.endTime) > now.getTime()
    : tomorrow ? p.isDaytime && p.startTime.slice(0, 10) === date
    : Date.parse(p.startTime) <= now.getTime() && now.getTime() < Date.parse(p.endTime));
  if (!Number.isFinite(period?.temperature) || !['F','C'].includes(period.temperatureUnit) || !period.shortForecast) throw new Error('No current forecast available.');
  const when = hour == null ? (tomorrow ? 'tomorrow during the day' : 'this hour')
    : `at ${hour % 12 || 12} ${hour < 12 ? 'a.m.' : 'p.m.'} ${tomorrow ? 'tomorrow' : 'today'}`;
  return { say: 'For ' + placeName + ', the National Weather Service forecasts ' + period.temperature + '°' + period.temperatureUnit + ' ' + when + ', ' + period.shortForecast + '.', validFrom: period.startTime, source: url };
}

// US ZIPs only. The shopper's grocery location is never reused for weather.
export async function weatherForecast(zip, tomorrow = false, fetcher = fetch, now = new Date(), hour = null) {
  if (!/^\d{5}$/.test(zip)) throw new Error('Enter a five-digit US ZIP.');
  const place = (await readJson('https://api.zippopotam.us/us/' + zip, fetcher)).places?.[0];
  if (!place || ![place.latitude, place.longitude].every(n => n != null && n !== '' && Number.isFinite(Number(n)))) throw new Error('Unknown ZIP.');
  return forecastAt(place.latitude, place.longitude, place['place name'], tomorrow, fetcher, now, hour);
}

/** A named US place, resolved by a geocoder, then the National Weather Service. */
export async function weatherForPlace(place, region = '', tomorrow = false, fetcher = fetch, now = new Date(), hour = null) {
  const name = String(place || '').trim();
  if (!name) throw new Error('Enter a five-digit US ZIP.');
  const data = await readJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(name) + '&count=8&language=en&format=json', fetcher);
  const rows = (Array.isArray(data?.results) ? data.results : []).filter((row) => row?.country_code === 'US' && Number.isFinite(Number(row.latitude)) && Number.isFinite(Number(row.longitude)));
  const wanted = foldPlace(region);
  const matched = wanted ? rows.filter((row) => foldPlace(row.admin1) === wanted) : rows;
  if (!matched.length) {
    const error = new Error('I couldn’t match that place to a US forecast.');
    error.code = 'unknown-place';
    throw error;
  }
  if (matched.length > 1) {
    const error = new Error(`I found more than one ${name}${region ? ` in ${region}` : ''}. Which one should I use?`);
    error.code = 'ambiguous-place';
    throw error;
  }
  return forecastAt(matched[0].latitude, matched[0].longitude, matched[0].name, tomorrow, fetcher, now, hour);
}
