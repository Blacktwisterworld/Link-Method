// language: JavaScript (ESM), file: public/js/webrtc.js, runtime: browser
// WebRTC IP leak — IPv4/IPv6, local IP, NAT type, mDNS hostname, time skew

/**
 * WebRTC se IP leak karo — IPv4 + IPv6, local + public, NAT type, mDNS.
 * Multi-STUN servers se cross-check.
 */
export async function collectWebRTC() {
  const result = {
    local_ip: null,
    local_ipv6: null,
    webrtc_public_ip: null,
    webrtc_public_ipv6: null,
    nat_type: null,
    mdns_hostname: null,
    time_skew_ms: null,
    candidates_count: 0,
    stun_reachable: false,
  };

  if (typeof RTCPeerConnection === 'undefined') {
    return result;
  }

  // time skew — victim clock vs server clock
  result.time_skew_ms = await checkTimeSkew();

  const ips = { ipv4: new Set(), ipv6: new Set() };
  let candidateCount = 0;

  try {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
        { urls: 'stun:stun.relay.metered.ca:80' },
      ],
    });

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      candidateCount++;

      const candidate = e.candidate.candidate;

      // IPv4 extract
      const ipv4Matches = candidate.match(/(\d{1,3}\.){3}\d{1,3}/g);
      if (ipv4Matches) {
        ipv4Matches.forEach((ip) => ips.ipv4.add(ip));
      }

      // IPv6 extract — kaafi patterns, broad match
      const ipv6Match = candidate.match(/([0-9a-fA-F]{1,4}(?::[0-9a-fA-F]{0,4}){2,7})/);
      if (ipv6Match && ipv6Match[0].includes(':')) {
        const addr = ipv6Match[0];
        // filter out junk — proper IPv6 me at least 3 colons hone chahiye
        if ((addr.match(/:/g) || []).length >= 3) {
          ips.ipv6.add(addr);
        }
      }

      // mDNS .local hostname
      const mdns = candidate.match(/[a-f0-9-]+\.local/);
      if (mdns && !result.mdns_hostname) {
        result.mdns_hostname = mdns[0];
      }
    };

    // data channel — ICE gathering trigger
    pc.createDataChannel('x');

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    // 5 sec wait — ICE candidates gather
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 5000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      };
    });

    result.candidates_count = candidateCount;
    result.stun_reachable = ips.ipv4.size > 0 || ips.ipv6.size > 0;

    pc.close();
  } catch (err) {
    console.warn('[webrtc] failed:', err.message);
  }

  // classify IPv4 — private vs public
  for (const ip of ips.ipv4) {
    if (isPrivateIPv4(ip)) {
      if (!result.local_ip) result.local_ip = ip;
    } else {
      if (!result.webrtc_public_ip) result.webrtc_public_ip = ip;
    }
  }

  // classify IPv6 — link-local vs global
  for (const ip of ips.ipv6) {
    if (isPrivateIPv6(ip)) {
      if (!result.local_ipv6) result.local_ipv6 = ip;
    } else {
      if (!result.webrtc_public_ipv6) result.webrtc_public_ipv6 = ip;
    }
  }

  // NAT type detect — heuristic
  if (result.local_ip && result.webrtc_public_ip) {
    result.nat_type = result.local_ip === result.webrtc_public_ip ? 'direct' : 'nat';
  } else if (result.webrtc_public_ip && !result.local_ip) {
    result.nat_type = 'symmetric_or_mdns';
  } else if (!result.webrtc_public_ip && candidateCount > 0) {
    result.nat_type = 'blocked';
  } else {
    result.nat_type = 'unknown';
  }

  return result;
}

/**
 * Time skew — victim clock vs server clock.
 * Server se ek request bhejo, round-trip time se offset nikaalo.
 * VPN detect ka signal: timezone mismatch + clock skew.
 */
async function checkTimeSkew() {
  try {
    const t0 = Date.now();
    const res = await fetch('/health', { cache: 'no-store' });
    const t1 = Date.now();

    if (!res.ok) return null;

    const data = await res.json();
    // server timestamp
    const serverTime = data.timestamp ? new Date(data.timestamp).getTime() : null;
    if (!serverTime) return null;

    // round-trip time
    const rtt = t1 - t0;
    // client ke clock ke hisaab se server time approx (midpoint)
    const clientMid = t0 + rtt / 2;
    const skew = clientMid - serverTime;

    return Math.round(skew);
  } catch {
    return null;
  }
}

/**
 * Private IPv4 check.
 */
function isPrivateIPv4(ip) {
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return true;
  if (ip.startsWith('172.')) {
    const second = parseInt(ip.split('.')[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('169.254.')) return true;   // link-local
  if (ip.startsWith('100.64.') || ip.startsWith('100.65.') || ip.startsWith('100.66.')) return true; // CGNAT
  if (ip.startsWith('0.')) return true;
  return false;
}

/**
 * Private IPv6 check.
 * fe80::/10 — link-local
 * fc00::/7 — unique local
 * ::1 — loopback
 * ff00::/8 — multicast
 */
function isPrivateIPv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::1') return true;
  if (lower.startsWith('fe80')) return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('ff')) return true;
  if (lower.startsWith('::ffff:')) return true; // IPv4-mapped
  return false;
}
