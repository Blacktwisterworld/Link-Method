// language: JavaScript (ESM), file: server/services/notify.js, runtime: Node.js 20
// Telegram alert — naya visit aaye to admin ko message

const TELEGRAM_API = 'https://api.telegram.org';

/**
 * Naya visit aaye to Telegram pe alert bhejo.
 * Agar TELEGRAM_BOT_TOKEN ya TELEGRAM_CHAT_ID set nahi hai to silently skip.
 */
export async function sendNotification(visit) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) return; // not configured, skip

  const text = formatMessage(visit);

  try {
    await fetch(`${TELEGRAM_API}/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    console.error('[NOTIFY] telegram send failed:', err.message);
  }
}

/**
 * Message format — visit details, HTML parse mode.
 */
function formatMessage(v) {
  const lines = [
    '<b>🔔 New Visit</b>',
    '',
    `<b>Hash:</b> <code>${escapeHtml(v.hash || 'n/a')}</code>`,
    `<b>IP:</b> ${escapeHtml(v.ip || 'n/a')}`,
  ];

  if (v.device) lines.push(`<b>Device:</b> ${escapeHtml(v.device)}`);
  if (v.os) lines.push(`<b>OS:</b> ${escapeHtml(v.os)}`);
  if (v.gps) lines.push(`<b>GPS:</b> ${escapeHtml(v.gps)}`);
  if (v.city) lines.push(`<b>City:</b> ${escapeHtml(v.city)}`);

  lines.push('');
  lines.push(`<b>Camera:</b> ${v.camera ? '✅ captured' : '❌ not captured'}`);
  lines.push(`<b>Time:</b> ${new Date().toISOString()}`);

  return lines.join('\n');
}

/**
 * HTML escape — Telegram HTML parse mode ke liye.
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Test message — setup verify karne ke liye.
 * Call: node -e "import('./server/services/notify.js').then(m => m.sendTest())"
 */
export async function sendTest() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId) {
    console.error('[NOTIFY] TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set');
    return false;
  }

  try {
    const res = await fetch(`${TELEGRAM_API}/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: '<b>✅ Photo Tracker</b> — test message, setup working.',
        parse_mode: 'HTML',
      }),
      signal: AbortSignal.timeout(5000),
    });

    const data = await res.json();
    if (!data.ok) {
      console.error('[NOTIFY] test failed:', data.description);
      return false;
    }
    console.log('[NOTIFY] test sent');
    return true;
  } catch (err) {
    console.error('[NOTIFY] test error:', err.message);
    return false;
  }
}
