// Personnalise l'aperçu des liens (iMessage, WhatsApp…) avec le prénom.
// Un lien de la forme  /?pour=Marie&ss=Noël%20en%20famille#r/…  donne
// « 🎅 Marie, ton Secret Santa t'attend ! ». Le résultat du tirage est dans
// la partie après #, que les aperçus ne reçoivent jamais.

const esc = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clean = (s) => (s || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 60);

export function personalize(html, name, eventName) {
  const title = `🎅 ${name}, ton Secret Santa t'attend !`;
  const desc = eventName
    ? `${eventName} : découvre à qui tu offres un cadeau… chut, c'est secret ! 🤫`
    : `Découvre à qui tu offres un cadeau cette année… chut, c'est secret ! 🤫`;
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${esc(desc)}$2`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${esc(desc)}$2`);
}

export default async (request, context) => {
  const url = new URL(request.url);
  const name = clean(url.searchParams.get("pour"));
  if (!name) return; // lien sans prénom : page normale
  const res = await context.next();
  if (!(res.headers.get("content-type") || "").includes("text/html")) return res;
  const html = personalize(await res.text(), name, clean(url.searchParams.get("ss")));
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  return new Response(html, { status: res.status, headers });
};

export const config = { path: ["/", "/index.html"] };
