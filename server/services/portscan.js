// language: JavaScript (ESM), file: server/services/portscan.js, runtime: Node.js 20
// Victim ke public IP pe common ports scan

import net from 'net';

// Common ports — jo scan karenge
const COMMON_PORTS = [
  21,   // FTP
  22,   // SSH
  23,   // Telnet
  25,   // SMTP
  53,   // DNS
  80,   // HTTP
  110,  // POP3
  139,  // NetBIOS
  143,  // IMAP
  443,  // HTTPS
  445,  // SMB
  1433, // MSSQL
  1521, // Oracle
  3306, // MySQL
  3389, // RDP
  5432, // PostgreSQL
  5900, // VNC
  6379, // Redis
  8080, // HTTP alt
  8443, // HTTPS alt
  8888, // HTTP alt
  9000, // misc
  27017, // MongoDB
];

// timeout per port — mobile/consumer network pe thoda zyada
const PORT_TIMEOUT_MS = 1500;

// max concurrent — Render free tier 512MB, zyada parallel nahi
const MAX_CONCURRENT = 8;

/**
 * IP pe common ports scan karo.
 * Open ports list return karta hai (number array).
 * Private IP skip, error pe empty array.
 */
export async function scanPorts(ip, ports = COMMON_PORTS) {
  if (!ip) return [];

  // private/local IP skip
  if (isPrivateIP(ip)) return [];

  const results = [];
  const queue = [...ports];

  // worker pool — max concurrent connections
  const workers = Array(Math.min(MAX_CONCURRENT, queue.length))
    .fill(null)
    .map(async () => {
      while (queue.length > 0) {
        const port = queue.shift();
        const open = await checkPort(ip, port);
        if (open) results.push(port);
      }
    });

  try {
    await Promise.all(workers);
  } catch (err) {
    console.error('[PORTSCAN] error:', err.message);
  }

  // sorted ascending
  return results.sort((a, b) => a - b);
}

/**
 * Single port check — TCP connect.
 * Open = connection success. Closed/timeout = false.
 */
function checkPort(ip, port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();

    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };

    socket.setTimeout(PORT_TIMEOUT_MS);

    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));

    // immediate connect, no TLS (raw TCP check)
    socket.connect(port, ip);
  });
}

/**
 * Private IP check — local ranges skip.
 */
function isPrivateIP(ip) {
  if (!ip) return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return true;
  if (ip.startsWith('172.')) {
    const second = parseInt(ip.split('.')[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith('169.254.')) return true;
  if (ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) return true;
  return false;
}

/**
 * Quick scan — sirf top 5 ports, fast result.
 */
export async function quickScan(ip) {
  return scanPorts(ip, [22, 80, 443, 3389, 8080]);
}

export { COMMON_PORTS };
