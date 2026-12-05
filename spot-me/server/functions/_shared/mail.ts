// Spot Me: sending email through Resend (the same sender as the Lumevina backend, in Spot Me's colours).
// Without RESEND_API_KEY it does nothing, so everything else still works before email is set up.
//
// Secrets: RESEND_API_KEY, FROM_EMAIL ("Spot Me <hello@your-domain>"), SITE_URL (the board's address)

export const esc = (t: unknown) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

export async function sendEmail(to: string, subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("FROM_EMAIL") ?? "Spot Me <hello@example.com>", to, subject, html }),
  }).catch((e) => { console.error("email", String(e)); return null; });
  if (res && !res.ok) console.error("email", res.status);
  return !!res?.ok;
}

/** A short email in the board's look: near-black, ivory text, one coral button. */
export function page(title: string, body: string, button?: { href: string; label: string }) {
  const btn = button && button.href
    ? `<p style="margin:22px 0 6px"><a href="${esc(button.href)}" style="background:#f3573f;color:#0e0d0c;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block">${esc(button.label)}</a></p>`
    : "";
  return `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;margin:0 auto;padding:28px 24px;color:#eae5dc;background:#0e0d0c">
  <p style="margin:0 0 6px;font:500 11px/1.6 ui-monospace,Menlo,monospace;letter-spacing:.18em;text-transform:uppercase;color:#a7a095">Spot Me</p>
  <h1 style="margin:0 0 16px;font-size:22px;line-height:1.2;letter-spacing:-.02em;color:#eae5dc">${esc(title)}</h1>
  ${body}${btn}
  <p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#a7a095">Use a spotter on heavy lifts and agree on a meeting spot inside the gym first.</p>
</div>`;
}

/** One paragraph of plain text (escaped). */
export const para = (t: string) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.55">${esc(t)}</p>`;
