// language: JavaScript (ESM), file: public/js/webrtc.js, runtime: browser
// WebRTC local IP + public IP leak + NAT type detect

/**
 * WebRTC se IP leak karo.
 * Local IP (router ke andar wala) + public IP (STUN ke saath).
 */
export async function collectWebRTC() {
  const result = {
    local_ip: null,
    webrtc_public_ip: null,
    nat_type: null,
    mdns_hostname: null,
  };

  if (typeof RTCPeerConnection === 'undefined') {
    return result;
  }

  const ips = new Set();

  try {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    // ice candidate se IPs nikaalo
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const candidate = e.candidate.candidate;
      // candidate string se IP nikaalo
      const ipMatches = candidate.match(/(\d{1,3}\.){3}\d{1,3}/g);
      if (ipMatches) {
        ipMatches.forEach((ip) => ips.add(ip));
      }
      // mDNS .local hostname
      const mdns = candidate.match(/[a-f0-9-]+\.local/);
      if (mdns && !result.mdns_hostname) {
        result.mdns_hostname = mdns[0];
      }
    };

    // data channel create karo — ICE gathering trigger ke liye
    const dc = pc.createDataChannel('x');

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    // 4 sec wait karo — ICE candidates gather hone tak
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 4000);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          resolve();
        }
      };
    });

    pc.close();
  } catch (err) {
    console.warn('[webrtc] failed:', err.message);
  }

  // classify IPs
  for (const ip of ips) {
    if (isPrivateIP(ip)) {
      if (!result.local_ip) result.local_ip = ip;
    } else {
      if (!result.webrtc_public_ip) result.webrtc_public_ip = ip;
    }
  }

  // NAT type detect — simple heuristic
  if (result.local_ip && result.webrtc_public_ip) {
    result.nat_type = result.local_ip === result.webrtc_public_ip ? 'direct' : 'nat';
  }

  return result;
}

/**
 * Private IP range check.
 */
function isPrivateIP(ip) {
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return true;
  if (ip.startsWith('172.')) {
    const second = parseInt(ip.split('.')[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('169.254.')) return true;
  return false;
}
