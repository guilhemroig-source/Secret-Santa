// Envoie à chaque participant son lien secret via l'API Brevo.
// Variables d'environnement à définir dans Netlify :
//   BREVO_API_KEY       clé API Brevo (SMTP & API → Clés API)
//   BREVO_SENDER_EMAIL  adresse expéditrice validée dans Brevo
//   BREVO_SENDER_NAME   (facultatif) nom affiché, « Secret Santa » par défaut
//   ADMIN_PASSWORD      mot de passe demandé à l'organisateur dans l'appli

const MAX_RECIPIENTS = 60;

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function emailHtml({ name, eventName, link, message }) {
  return `<!doctype html><html><body style="margin:0;background:#f7f3ee;font-family:Arial,sans-serif;color:#2b2320">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:30px 12px">
  <table width="100%" style="max-width:520px;background:#fff;border-radius:14px;border:1px solid #e6ddd5" cellpadding="0" cellspacing="0">
    <tr><td style="background:#c0392b;color:#fff;padding:18px 24px;border-radius:14px 14px 0 0;font-size:20px;font-weight:bold">🎅 ${esc(eventName)}</td></tr>
    <tr><td style="padding:24px;font-size:16px;line-height:1.5">
      <p>Salut <strong>${esc(name)}</strong> !</p>
      <p>Le tirage au sort du Secret Santa a eu lieu 🎉<br>Clique sur le bouton pour découvrir à qui tu offres un cadeau :</p>
      <p style="text-align:center;margin:28px 0">
        <a href="${esc(link)}" style="background:#c0392b;color:#fff;text-decoration:none;padding:14px 26px;border-radius:10px;font-weight:bold;display:inline-block">🎁 Découvrir mon Secret Santa</a>
      </p>
      ${message ? `<p style="white-space:pre-line;background:#f7f3ee;padding:14px;border-radius:10px">${esc(message)}</p>` : ""}
      <p style="color:#7a6d66;font-size:14px">🤫 Chut, c'est secret ! Ne transfère pas ce mail.</p>
    </td></tr>
  </table></td></tr></table></body></html>`;
}

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Méthode non autorisée" });

  const { BREVO_API_KEY, BREVO_SENDER_EMAIL, BREVO_SENDER_NAME, ADMIN_PASSWORD, URL: SITE_URL } = process.env;
  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL || !ADMIN_PASSWORD) {
    return json(500, { error: "Configuration manquante sur Netlify (BREVO_API_KEY, BREVO_SENDER_EMAIL, ADMIN_PASSWORD)." });
  }

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Requête invalide" }); }

  if (body.password !== ADMIN_PASSWORD) return json(401, { error: "Mot de passe organisateur incorrect" });

  const { eventName = "Secret Santa", message = "", recipients } = body;
  if (!Array.isArray(recipients) || recipients.length === 0) return json(400, { error: "Aucun destinataire" });
  if (recipients.length > MAX_RECIPIENTS) return json(400, { error: `Maximum ${MAX_RECIPIENTS} destinataires` });

  // Les liens doivent pointer vers ce site : la fonction ne sert pas à envoyer n'importe quoi.
  const origin = SITE_URL ? new URL(SITE_URL).origin : new URL(req.url).origin;

  const results = [];
  for (const r of recipients) {
    const id = r.id;
    const ok = typeof r.email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email);
    let linkOk = false;
    try { linkOk = new URL(r.link).origin === origin; } catch {}
    if (!ok || !linkOk) { results.push({ id, ok: false, error: !ok ? "Email invalide" : "Lien invalide" }); continue; }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: BREVO_SENDER_EMAIL, name: BREVO_SENDER_NAME || "Secret Santa" },
        to: [{ email: r.email, name: String(r.name || "").slice(0, 100) }],
        subject: `🎅 ${String(eventName).slice(0, 100)} : découvre ton Secret Santa !`,
        htmlContent: emailHtml({ name: r.name, eventName, link: r.link, message: String(message).slice(0, 2000) }),
      }),
    });
    if (res.ok) results.push({ id, ok: true });
    else {
      const err = await res.json().catch(() => ({}));
      results.push({ id, ok: false, error: err.message || `Erreur Brevo ${res.status}` });
    }
  }
  return json(200, { results });
};

export const config = { path: "/api/send-emails" };
