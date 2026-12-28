// language: JavaScript (ESM), file: server/services/osint.js, runtime: Node.js 20
// OSINT enrich — geoip + reverse DNS + WHOIS + VPN detect + port scan

import dns from 'dns/promises';
import { geoipLookup, isPrivateIP } from './geoip.js';
import { scanPorts } from './portscan.js';

const dnsResolve = dns;

/**
 * Visit ko enrich karo — IP se saara OSINT data nikaalo.
 * Geoip + reverse DNS + WHOIS + VPN detect + port scan.
 * Sab async, parallel jahan possible ho.
 */
export async function enrichVisit(visitId, ip) {
  if (!ip || isPrivateIP(ip)) {
    return { city: null, region: null, country: null, isp: null, asn: null, lat: null, lon: null };
  }

  // parallel me chalao — geoip, reverse DNS, WHOIS
  const [geo, rdns, whois, ports] = await Promise.all([
    geoipLookup(ip).catch(() => null),
    reverseDNS(ip).catch(() => null),
    whoisLookup(ip).catch(() => null),
    scanPorts(ip).catch(() => []),
  ]);

  const geoData = geo || {};
  const whoisData = whois || {};

  // VPN/proxy detect — geoip flag + whois org pattern + reverse DNS pattern
  const vpnSignal = detectVPN(geoData, whoisData, rdns);

  return {
    city: geoData.city || null,
    region: geoData.region || null,
    country: geoData.country || null,
    isp: geoData.isp || whoisData.netName || null,
    asn: geoData.asn || whoisData.asn || null,
    lat: geoData.lat || null,
    lon: geoData.lon || null,
    is_vpn: vpnSignal.is_vpn,
    is_proxy: geoData.is_proxy || vpnSignal.is_proxy,
    open_ports: ports.length > 0 ? ports : null,

    // extra enrich (raw me chala jayega)
    _org: geoData.org || null,
    _rdns: rdns,
    _whois_org: whoisData.orgName || null,
    _whois_country: whoisData.country || null,
    _is_hosting: geoData.is_hosting || false,
    _is_mobile: geoData.is_mobile || false,
  };
}

/**
 * Reverse DNS — IP ka hostname nikaalo.
 * Datacenter/VPN hostnames me patterns hote hain (e.g. "vpn", "host", "datacenter").
 */
async function reverseDNS(ip) {
  try {
    const hostnames = await dnsResolve.reverse(ip);
    return hostnames && hostnames.length > 0 ? hostnames[0] : null;
  } catch {
    return null;
  }
}

/**
 * WHOIS lookup — IP block ka owner.
 * Free API: whois.cymru.com (ASN lookup) — reliable aur fast.
 */
async function whoisLookup(ip) {
  try {
    // whois.cymru.com — port 43 pe query, ya HTTP API
    // HTTP se kar rahe hain — simple
    const url = `https://whois.cymru.com/cgi-bin/whois.cgi?action=whois_nic_arin&query=${encodeURIComponent(ip)}`;
    // Cymru ka CGI slow hai, use ipinfo free alternative
    const res = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, {
      headers: { 'User-Agent': 'photo-tracker/1.0' },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) return null;

    const data = await res.json();
    return {
      orgName: data.org || null,
      asn: data.org?.split(' ')[0] || null,
      country: data.country || null,
      hostname: data.hostname || null,
      city: data.city || null,
      region: data.region || null,
    };
  } catch (err) {
    // ipinfo fail ho to cymru try karo (optional)
    try {
      return await cymruLookup(ip);
    } catch {
      return null;
    }
  }
}

/**
 * Cymru ASN lookup — fallback.
 */
async function cymruLookup(ip) {
  try {
    const url = `https://api.bgpview.io/ip/${encodeURIComponent(ip)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = await res.json();

    const asn = data?.data?.asns?.[0];
    return {
      orgName: asn?.name || null,
      asn: asn ? `AS${asn.asn}` : null,
      country: asn?.country_code || null,
    };
  } catch {
    return null;
  }
}

/**
 * VPN/proxy detect — multiple signals ka combination.
 * 1. Geoip ka proxy/hosting flag
 * 2. Reverse DNS me vpn/host/cloud pattern
 * 3. WHOIS org me known VPN provider naam
 */
function detectVPN(geo, whois, rdns) {
  let score = 0;

  if (geo?.is_vpn || geo?.is_proxy) score += 2;
  if (geo?.is_hosting) score += 2;

  const rdnsLower = (rdns || '').toLowerCase();
  if (rdnsLower) {
    if (/(vpn|proxy|host|datacenter|cloud|server|vps|colo)/.test(rdnsLower)) score += 2;
    if (/(digitalocean|linode|vultr|aws|azure|gcp|ovh|hetzner|contabo)/.test(rdnsLower)) score += 2;
  }

  const whoisOrgLower = ((whois?.orgName || '') + ' ' + (whois?.hostname || '')).toLowerCase();
  if (whoisOrgLower) {
    if (/(vpn|proxy|hosting|datacenter|cloud|server|vps|colo)/.test(whoisOrgLower)) score += 2;
    if (/(digitalocean|linode|vultr|amazon|google|microsoft|ovh|hetzner|contabo|nordvpn|expressvpn|surfshark)/.test(whoisOrgLower)) score += 2;
  }

  return {
    is_vpn: score >= 2,
    is_proxy: score >= 2,
    score,
    signals: {
      geoip_proxy: geo?.is_proxy || false,
      geoip_hosting: geo?.is_hosting || false,
      rdns_pattern: rdnsLower || null,
      whois_org: whois?.orgName || null,
    },
  };
}

export { reverseDNS, whoisLookup, detectVPN };
