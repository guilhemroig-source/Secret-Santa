(function () {
  "use strict";

  const STORAGE_KEY = "secret-santa:v1";
  const app = document.getElementById("app");

  // ---------- Stockage ----------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (data && Array.isArray(data.events)) return data;
    } catch (e) { /* stockage indisponible */ }
    return { events: [] };
  }
  let state = load();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast("⚠️ Impossible d'enregistrer dans ce navigateur"); }
  }

  const uid = () => Math.random().toString(36).slice(2, 10);
  const getEvent = (id) => state.events.find((e) => e.id === id);
  const personName = (ev, pid) => (ev.participants.find((p) => p.id === pid) || {}).name || "?";

  // ---------- Utilitaires ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  let toastTimer;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }
  function formatDate(d) {
    if (!d) return "";
    const dt = new Date(d + "T12:00:00");
    return isNaN(dt) ? d : dt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast("Lien copié 📋"); }
    catch (e) { window.prompt("Copiez ce lien :", text); }
  }

  // Les liens individuels contiennent le résultat, légèrement brouillé
  // pour qu'on ne puisse pas le lire d'un simple coup d'œil.
  const KEY = new TextEncoder().encode("ho-ho-ho-joyeux-noel");
  function encodeToken(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    const x = bytes.map((b, i) => b ^ KEY[i % KEY.length]);
    let bin = "";
    x.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeToken(tok) {
    try {
      // Tolérant aux caractères ajoutés par les messageries (espaces, retours à la ligne…)
      let clean = tok;
      try { clean = decodeURIComponent(tok); } catch (e) {}
      clean = clean.replace(/[^A-Za-z0-9_-]/g, "");
      const b64 = clean.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0)).map((b, i) => b ^ KEY[i % KEY.length]);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }
  function revealLink(ev, giverId) {
    const t = (v) => String(v || "").trim();
    const eventName = t(ev.name);
    const token = encodeToken({
      e: eventName, g: t(personName(ev, giverId)), r: t(personName(ev, ev.result[giverId])),
      d: t(ev.date), b: t(ev.budget), m: t(ev.message),
    });
    // Le prénom (visible) sert à personnaliser l'aperçu du lien ; le résultat reste après le #.
    const q = new URLSearchParams({ pour: t(personName(ev, giverId)) });
    if (eventName) q.set("ss", eventName);
    return location.href.split(/[?#]/)[0] + "?" + q.toString().replace(/\+/g, "%20") + "#r/" + token;
  }
  function inviteText(ev, giverId) {
    return `🎅 Salut ${personName(ev, giverId).trim()} ! Le tirage du Secret Santa « ${String(ev.name || "").trim()} » a eu lieu. ` +
      `Découvre à qui tu offres un cadeau (chut, c'est secret !) 👇`;
  }

  // ---------- Routeur ----------
  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    const [view, arg] = [h.split("/")[0], h.split("/").slice(1).join("/")];
    window.scrollTo(0, 0);
    if (view === "e" && getEvent(arg)) return renderEvent(getEvent(arg));
    if (view === "p" && getEvent(arg) && getEvent(arg).result) return renderParty(getEvent(arg));
    if (view === "r") return renderReveal(decodeToken(arg));
    renderHome();
  }
  window.addEventListener("hashchange", route);

  // ---------- Accueil ----------
  function renderHome() {
    const events = state.events;
    app.innerHTML = `
      <section class="hero">
        <div class="emoji">🎁</div>
        <h1>Vos Secret Santa</h1>
        <p class="muted">Créez un tirage, ajoutez les participants, puis envoyez à chacun son lien secret.</p>
        <button class="btn big" data-action="new-event">+ Nouveau Secret Santa</button>
      </section>
      ${events.map((ev) => `
        <a class="card event-link" href="#e/${ev.id}">
          <div class="spread">
            <h2 style="margin:0">${esc(ev.name || "Sans nom")}</h2>
            ${ev.result ? '<span class="badge done">Tirage fait ✓</span>' : '<span class="badge">En préparation</span>'}
          </div>
          <div class="muted small">
            ${ev.participants.length} participant${ev.participants.length > 1 ? "s" : ""}
            ${ev.date ? " · " + esc(formatDate(ev.date)) : ""}
            ${ev.budget ? " · " + esc(ev.budget) + " €" : ""}
          </div>
        </a>`).join("")}
      <div class="row small" style="justify-content:center;margin-top:24px">
        <button class="btn secondary" data-action="export">⬇️ Sauvegarder (fichier)</button>
        <label class="btn secondary" style="margin:0;font-weight:600">⬆️ Restaurer
          <input type="file" accept="application/json" data-action="import" hidden>
        </label>
      </div>
      <p class="muted small" style="text-align:center">Les données sont enregistrées uniquement dans ce navigateur.</p>`;
  }

  // ---------- Page d'un Secret Santa ----------
  function renderEvent(ev) {
    const drawn = !!ev.result;
    const opts = ev.participants.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("");
    app.innerHTML = `
      <p><a href="#">← Tous les Secret Santa</a></p>
      <div class="card">
        <div class="field">
          <label for="f-name">Nom du Secret Santa</label>
          <input id="f-name" data-field="name" value="${esc(ev.name)}" placeholder="Ex : Noël en famille">
        </div>
        <div class="grid2">
          <div class="field">
            <label for="f-date">Date de l'échange</label>
            <input id="f-date" type="date" data-field="date" value="${esc(ev.date)}">
          </div>
          <div class="field">
            <label for="f-budget">Budget (€)</label>
            <input id="f-budget" type="number" min="0" step="1" data-field="budget" value="${esc(ev.budget)}" placeholder="Ex : 30">
          </div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label for="f-msg">Message pour les participants (facultatif)</label>
          <textarea id="f-msg" data-field="message" placeholder="Ex : On se retrouve chez Mamie à 19h !">${esc(ev.message)}</textarea>
        </div>
      </div>

      <div class="card">
        <h2>👥 Participants (${ev.participants.length})</h2>
        ${drawn ? "" : `
          <form class="row" data-action="add-person" style="margin-bottom:10px">
            <input class="grow" name="name" placeholder="Prénom" required autocomplete="off">
            <input class="grow" name="email" type="email" placeholder="Email (facultatif)" autocomplete="off">
            <button class="btn">Ajouter</button>
          </form>`}
        <ul class="list">
          ${ev.participants.map((p) => `
            <li>
              <span class="name">${esc(p.name)}</span>
              <span class="muted small">${esc(p.email || "")}</span>
              ${drawn ? "" : `<button class="btn secondary icon" data-action="remove-person" data-id="${p.id}" title="Retirer">✕</button>`}
            </li>`).join("") || '<li class="muted">Aucun participant pour l\'instant.</li>'}
        </ul>
      </div>

      <div class="card">
        <h2>🚫 Exclusions</h2>
        <p class="muted small">Pour éviter qu'un couple se tire mutuellement, ou de retomber sur la même personne que l'an dernier.</p>
        ${drawn || ev.participants.length < 2 ? "" : `
          <form class="row" data-action="add-exclusion" style="margin-bottom:10px">
            <select class="grow" name="a">${opts}</select>
            <select name="dir" style="flex:0 0 auto;width:auto">
              <option value="both">↔ ne se tirent pas</option>
              <option value="one">→ n'offre pas à</option>
            </select>
            <select class="grow" name="b">${opts}</select>
            <button class="btn secondary">Ajouter</button>
          </form>`}
        <div>
          ${ev.exclusions.map((x, i) => `
            <span class="chip">${esc(personName(ev, x.a))} ${x.both ? "↔" : "→"} ${esc(personName(ev, x.b))}
              ${drawn ? "" : `<button data-action="remove-exclusion" data-index="${i}" title="Supprimer">✕</button>`}
            </span>`).join("") || '<span class="muted small">Aucune exclusion.</span>'}
        </div>
      </div>

      ${drawn ? renderResults(ev) : `
        <div class="card" style="text-align:center">
          <div id="draw-error"></div>
          <button class="btn big green" data-action="draw" ${ev.participants.length < 3 ? "disabled" : ""}>🎲 Lancer le tirage</button>
          ${ev.participants.length < 3 ? '<p class="muted small">Il faut au moins 3 participants.</p>' : ""}
        </div>`}

      <p style="text-align:center"><button class="btn secondary small" data-action="delete-event">🗑️ Supprimer ce Secret Santa</button></p>`;
  }

  function renderResults(ev) {
    const canShare = !!navigator.share;
    return `
      <div class="card">
        <div class="spread">
          <h2 style="margin:0">✨ Tirage effectué</h2>
          <a class="btn" href="#p/${ev.id}">📱 Mode soirée</a>
        </div>
        <p class="muted small">Envoyez à chacun son lien personnel : il ne verra que la personne à qui il offre. Vous-même ne voyez rien, sauf si vous le décidez.</p>
        <ul class="list">
          ${ev.participants.map((p) => {
            const sent = ev.sent && ev.sent[p.id];
            return `
            <li>
              <span class="name">${esc(p.name)} ${sent ? '<span class="badge done" title="Email envoyé">✉️ envoyé</span>' : ""}</span>
              <input type="email" class="grow" style="flex:2 1 180px" data-email-id="${p.id}" value="${esc(p.email || "")}" placeholder="Email">
              <button class="btn secondary icon" data-action="copy-link" data-id="${p.id}" title="Copier le lien">📋 Lien</button>
              ${canShare ? `<button class="btn secondary icon" data-action="share" data-id="${p.id}" title="Partager">📤</button>` : ""}
            </li>`;
          }).join("")}
        </ul>
        <div id="send-status"></div>
        <div class="row" style="justify-content:center;margin-top:14px">
          <button class="btn green" data-action="send-emails">✉️ Envoyer les emails</button>
        </div>
        <p class="muted small" style="text-align:center;margin-bottom:0">Envoi via Brevo aux participants qui ont un email${ev.sent && Object.keys(ev.sent).length ? ", sauf ceux déjà marqués « envoyé »" : ""}.</p>
      </div>
      <details class="card">
        <summary style="cursor:pointer;font-weight:600">🙈 Voir tous les résultats (spoiler !)</summary>
        <ul class="list" style="margin-top:10px">
          ${ev.participants.map((p) => `<li><span class="name">${esc(p.name)}</span> → <strong>${esc(personName(ev, ev.result[p.id]))}</strong></li>`).join("")}
        </ul>
      </details>
      <p style="text-align:center">
        <button class="btn secondary" data-action="undraw">↩️ Annuler le tirage (pour modifier)</button>
        <button class="btn secondary" data-action="redraw">🔄 Refaire le tirage</button>
      </p>`;
  }

  // ---------- Mode soirée (un seul appareil qui tourne) ----------
  function renderParty(ev, revealFor) {
    ev.seen = ev.seen || {};
    if (revealFor) {
      const p = ev.participants.find((x) => x.id === revealFor);
      app.innerHTML = `
        <div class="card reveal">
          <p>C'est bien toi, <strong>${esc(p.name)}</strong> ?</p>
          <p class="muted small">Assure-toi que personne ne regarde l'écran 👀</p>
          <button class="gift" data-action="party-open" data-id="${p.id}" aria-label="Ouvrir le cadeau">🎁</button>
          <p class="muted">Touche le cadeau pour découvrir ton Secret Santa</p>
          <div id="party-target"></div>
        </div>`;
      return;
    }
    app.innerHTML = `
      <p><a href="#e/${ev.id}">← Retour</a></p>
      <div class="card">
        <h1>📱 ${esc(ev.name)}</h1>
        <p class="muted">Faites passer l'appareil : chacun touche son prénom, découvre sa personne, puis cache le résultat.</p>
        <div class="party-names">
          ${ev.participants.map((p) => `<button class="btn ${ev.seen[p.id] ? "seen" : ""}" data-action="party-pick" data-id="${p.id}">${ev.seen[p.id] ? "✓ " : ""}${esc(p.name)}</button>`).join("")}
        </div>
      </div>`;
  }

  // ---------- Page de révélation (lien personnel) ----------
  function renderReveal(data) {
    if (!data || !data.g || !data.r) {
      app.innerHTML = `<div class="card reveal"><div class="gift">🤔</div><h2>Lien invalide</h2><p class="muted">Ce lien semble incomplet. Demandez à l'organisateur de vous le renvoyer.</p></div>`;
      return;
    }
    app.innerHTML = `
      <div class="card reveal">
        <p class="muted">${esc(data.e)}</p>
        <h1>Bonjour ${esc(data.g)} ! 👋</h1>
        <p>Ton Secret Santa est prêt. Touche le cadeau pour découvrir à qui tu vas offrir un présent.</p>
        <button class="gift" data-action="open-gift" aria-label="Ouvrir le cadeau">🎁</button>
        <div id="target" hidden>
          <p style="margin:18px 0 0">Tu offres un cadeau à…</p>
          <div class="target">${esc(data.r)}</div>
          ${data.b ? `<p class="info-line">💶 Budget : <strong>${esc(data.b)} €</strong></p>` : ""}
          ${data.d ? `<p class="info-line">📅 Échange le <strong>${esc(formatDate(data.d))}</strong></p>` : ""}
          ${data.m ? `<p class="info-line" style="white-space:pre-line">💬 ${esc(data.m)}</p>` : ""}
          <p class="muted small" style="margin-top:20px">🤫 Garde le secret !</p>
        </div>
      </div>`;
  }

  // ---------- Actions ----------
  function doDraw(ev) {
    const ids = ev.participants.map((p) => p.id);
    const pairs = [];
    ev.exclusions.forEach((x) => { pairs.push([x.a, x.b]); if (x.both) pairs.push([x.b, x.a]); });
    const result = window.SecretSantaDraw.draw(ids, pairs, { symmetric: false });
    if (!result) return false;
    ev.result = result;
    ev.drawnAt = new Date().toISOString();
    ev.seen = {};
    ev.sent = {};
    save();
    return true;
  }

  function confetti() {
    const chars = ["🎉", "✨", "🎁", "❄️", "⭐"];
    for (let i = 0; i < 24; i++) {
      const s = document.createElement("span");
      s.textContent = chars[i % chars.length];
      s.style.cssText = `position:fixed;top:-40px;left:${Math.random() * 100}vw;font-size:${18 + Math.random() * 18}px;z-index:20;pointer-events:none;transition:transform ${1.4 + Math.random()}s ease-in, opacity 2s`;
      document.body.appendChild(s);
      requestAnimationFrame(() => {
        s.style.transform = `translateY(${window.innerHeight + 80}px) rotate(${Math.random() * 360}deg)`;
        s.style.opacity = "0.2";
      });
      setTimeout(() => s.remove(), 2600);
    }
  }

  const currentEvent = () => getEvent(location.hash.split("/")[1]);

  app.addEventListener("input", (e) => {
    const field = e.target.dataset.field;
    const ev = currentEvent();
    if (field && ev) { ev[field] = e.target.value; save(); }
    const emailId = e.target.dataset.emailId;
    if (emailId && ev) {
      const p = ev.participants.find((x) => x.id === emailId);
      if (p) { p.email = e.target.value.trim(); if (ev.sent) delete ev.sent[emailId]; save(); }
    }
  });

  const PWD_KEY = "secret-santa:admin-password";
  async function sendEmails(ev, btn) {
    const status = document.getElementById("send-status");
    const withEmail = ev.participants.filter((p) => p.email);
    if (!withEmail.length) { toast("Ajoutez au moins un email"); return; }
    let targets = withEmail.filter((p) => !(ev.sent && ev.sent[p.id]));
    if (!targets.length) {
      if (!confirm("Tous les emails ont déjà été envoyés. Les renvoyer à tout le monde ?")) return;
      targets = withEmail;
    }
    const missing = ev.participants.length - withEmail.length;
    if (!confirm(`Envoyer ${targets.length} email${targets.length > 1 ? "s" : ""} ?` +
      (missing ? `\n(${missing} participant${missing > 1 ? "s" : ""} sans email : pensez à leur envoyer le lien autrement.)` : ""))) return;

    let password = "";
    try { password = localStorage.getItem(PWD_KEY) || ""; } catch (e) {}
    if (!password) password = prompt("Mot de passe organisateur (défini dans Netlify) :") || "";
    if (!password) return;

    btn.disabled = true; btn.textContent = "Envoi en cours…";
    try {
      const res = await fetch("/api/send-emails", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          password, eventName: ev.name || "Secret Santa", message: ev.message || "",
          recipients: targets.map((p) => ({ id: p.id, name: p.name, email: p.email, link: revealLink(ev, p.id) })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { try { localStorage.removeItem(PWD_KEY); } catch (e) {} }
      if (!res.ok) throw new Error(data.error || (res.status === 404 ? "Envoi indisponible : l'appli doit être déployée sur Netlify." : "Erreur " + res.status));
      try { localStorage.setItem(PWD_KEY, password); } catch (e) {}
      ev.sent = ev.sent || {};
      const failed = [];
      data.results.forEach((r) => { if (r.ok) ev.sent[r.id] = new Date().toISOString(); else failed.push(`${personName(ev, r.id)} : ${r.error}`); });
      save(); renderEvent(ev);
      if (failed.length) document.getElementById("send-status").innerHTML =
        `<div class="alert">Certains emails n'ont pas pu partir :<br>${failed.map(esc).join("<br>")}</div>`;
      else toast("Emails envoyés 🎉");
    } catch (err) {
      btn.disabled = false; btn.textContent = "✉️ Envoyer les emails";
      status.innerHTML = `<div class="alert">${esc(err.message || "Envoi impossible")}</div>`;
    }
  }

  app.addEventListener("submit", (e) => {
    e.preventDefault();
    const ev = currentEvent();
    const f = e.target;
    const action = f.dataset.action;
    if (action === "add-person") {
      const name = f.elements.name.value.trim();
      if (!name) return;
      if (ev.participants.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        toast("Ce prénom est déjà dans la liste"); return;
      }
      ev.participants.push({ id: uid(), name, email: f.elements.email.value.trim() });
      save(); renderEvent(ev);
      app.querySelector('[data-action="add-person"] input').focus();
    }
    if (action === "add-exclusion") {
      const a = f.elements.a.value, b = f.elements.b.value, both = f.elements.dir.value === "both";
      if (a === b) { toast("Choisissez deux personnes différentes"); return; }
      const dup = ev.exclusions.some((x) => (x.a === a && x.b === b) || (x.both && x.a === b && x.b === a) || (both && x.a === b && x.b === a));
      if (dup) { toast("Cette exclusion existe déjà"); return; }
      ev.exclusions.push({ a, b, both });
      save(); renderEvent(ev);
    }
  });

  app.addEventListener("change", (e) => {
    if (e.target.dataset.action !== "import") return;
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((txt) => {
      const data = JSON.parse(txt);
      if (!data || !Array.isArray(data.events)) throw new Error();
      const known = new Set(state.events.map((x) => x.id));
      data.events.forEach((x) => { if (!known.has(x.id)) state.events.push(x); });
      save(); renderHome(); toast("Sauvegarde restaurée ✓");
    }).catch(() => toast("Fichier invalide"));
  });

  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || el.tagName === "FORM" || el.tagName === "INPUT") return;
    const action = el.dataset.action;
    const ev = currentEvent();

    switch (action) {
      case "new-event": {
        const n = { id: uid(), name: "", date: "", budget: "", message: "", participants: [], exclusions: [], result: null };
        state.events.unshift(n); save();
        location.hash = "e/" + n.id;
        setTimeout(() => document.getElementById("f-name")?.focus(), 50);
        break;
      }
      case "remove-person":
        ev.participants = ev.participants.filter((p) => p.id !== el.dataset.id);
        ev.exclusions = ev.exclusions.filter((x) => x.a !== el.dataset.id && x.b !== el.dataset.id);
        save(); renderEvent(ev); break;
      case "remove-exclusion":
        ev.exclusions.splice(+el.dataset.index, 1);
        save(); renderEvent(ev); break;
      case "draw":
        if (doDraw(ev)) { renderEvent(ev); confetti(); toast("Tirage effectué 🎉"); }
        else document.getElementById("draw-error").innerHTML =
          '<div class="alert">Impossible de trouver un tirage qui respecte toutes les exclusions. Essayez d\'en retirer quelques-unes.</div>';
        break;
      case "redraw":
        if (confirm("Refaire le tirage ? Les liens déjà envoyés ne seront plus valables.")) {
          doDraw(ev); renderEvent(ev); confetti(); toast("Nouveau tirage effectué 🎉");
        }
        break;
      case "undraw":
        if (confirm("Annuler le tirage ? Les liens déjà envoyés ne seront plus valables.")) {
          ev.result = null; ev.sent = {}; save(); renderEvent(ev);
        }
        break;
      case "copy-link": copy(revealLink(ev, el.dataset.id)); break;
      case "send-emails": sendEmails(ev, el); break;
      case "share":
        // Le lien est passé à part (url) : iOS le reconnaît entier et affiche l'aperçu.
        navigator.share({ text: inviteText(ev, el.dataset.id), url: revealLink(ev, el.dataset.id) }).catch(() => {});
        break;
      case "delete-event":
        if (confirm(`Supprimer « ${ev.name || "Sans nom"} » ?`)) {
          state.events = state.events.filter((x) => x.id !== ev.id); save();
          location.hash = "";
        }
        break;
      case "export": {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "secret-santa-sauvegarde.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        break;
      }
      case "open-gift":
        el.hidden = true;
        document.getElementById("target").hidden = false;
        confetti();
        break;
      case "party-pick": renderParty(ev, el.dataset.id); break;
      case "party-open": {
        const id = el.dataset.id;
        el.hidden = true;
        document.getElementById("party-target").innerHTML = `
          <p style="margin:18px 0 0">Tu offres un cadeau à…</p>
          <div class="target">${esc(personName(ev, ev.result[id]))}</div>
          <button class="btn big" data-action="party-done" data-id="${id}">🙈 J'ai retenu, cacher</button>`;
        confetti();
        break;
      }
      case "party-done":
        ev.seen = ev.seen || {};
        ev.seen[el.dataset.id] = true; save();
        renderParty(ev);
        break;
    }
  });

  route();
})();
