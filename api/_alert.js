// New-enquiry / new-booking email alerts via Resend (https://resend.com).
// OFF until both env vars are set in Vercel: RESEND_API_KEY and ALERT_EMAIL (comma-separated list allowed).
// Optional ALERT_FROM (default "Roadies Website <onboarding@resend.dev>"; use your own verified domain sender once set up).
// Never blocks or fails the customer's request: errors are logged only, with a 4s timeout.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export async function sendAlert(subject, rows) {
  const key = process.env.RESEND_API_KEY, to = String(process.env.ALERT_EMAIL || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!key || !to.length) return false;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#123D2B"><h2 style="margin:0 0 12px;font-size:18px">${esc(subject)}</h2><table cellpadding="6" style="border-collapse:collapse">${rows.filter(r => r[1] !== undefined && r[1] !== '').map(([k, v]) => `<tr><td style="color:#5b6b62;vertical-align:top">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table><p style="margin-top:16px"><a href="https://roadiestravelclub.com/dashboard" style="color:#176B45">Open the team dashboard</a></p></div>`;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: ctl.signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.ALERT_FROM || 'Roadies Website <onboarding@resend.dev>', to, subject, html }) });
    if (!r.ok) console.error('alert email failed', r.status);
    return r.ok;
  } catch (e) { console.error('alert email error', e && e.name); return false; } finally { clearTimeout(t); }
}
