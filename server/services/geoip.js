// language: JavaScript (ESM), file: server/services/geoip.js, runtime: Node.js 20
// IP → geolocation + ISP + ASN + VPN/proxy detect

/**
 * IP address ko geolocate karo — free ip-api.com API.
 * Rate limit: 45 requests per minute (free tier).
 * Ye function single IP ke liye hai.
 */
export async function geoipLookup(ip) {
  if (!ip) return null;

  // private/local IP skip
  if (isPrivateIP(ip)) {
    return { is_private: true, ip };
  }

  try {
    const url = `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,regionName,city,isp,org,as,lat,lon,proxy,hosting,mobile`;

    const response = await fetch(url, {
      headers: { 'User-Agent': 'photo-tracker/1.0' },
      signal: AbortSignal.timeout(5000), // 5s timeout
    });

    if (!response.ok) return null;

    const data = await response.json();

    if (data.status !== 'success') {
      return { ip, error: data.message || 'lookup_failed' };
    }

    return {
      ip,
      country: data.country || null,
      region: data.regionName || null,
      city: data.city || null,
      isp: data.isp || null,
      org: data.org || null,
      asn: data.as || null,
      lat: typeof data.lat === 'number' ? data.lat : null,
      lon: typeof data.lon === 'number' ? data.lon : null,
      is_vpn: data.proxy === true || data.hosting === true,
      is_proxy: data.proxy === true,
      is_hosting: data.hosting === true,
      is_mobile: data.mobile === true,
    };
  } catch (err) {
    console.error('[GEOIP] lookup failed:', err.message);
    return { ip, error: err.message };
  }
}

/**
 * Private IP range check — local/private addresses.
 */
export function isPrivateIP(ip) {
  if (!ip) return true;

  // IPv4 private ranges
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return true;
  if (ip.startsWith('172.')) {
    const second = parseInt(ip.split('.')[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('169.254.')) return true; // link-local

  // IPv6 private
  if (ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) return true;

  return false;
}

/**
 * Bulk lookup — multiple IPs (optional).
 */
export async function geoipBulk(ips = []) {
  if (ips.length === 0) return [];

  try {
    const url = 'http://ip-api.com/batch?fields=status,country,regionName,city,isp,org,as,lat,lon,proxy,hosting';
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ips.map((ip) => ({ query: ip }))),
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return [];

    const data = await response.json();
    return data.map((d, i) => ({
      ip: ips[i],
      country: d.country || null,
      region: d.regionName || null,
      city: d.city || null,
      isp: d.isp || null,
      asn: d.as || null,
      lat: d.lat || null,
      lon: d.lon || null,
      is_vpn: d.proxy === true || d.hosting === true,
    }));
  } catch (err) {
    console.error('[GEOIP] bulk failed:', err.message);
    return [];
  }
}
