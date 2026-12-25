// Warteliste "The Agent sin Name" – Cloudflare Worker, Adresse https://liste.liofree.com
// Braucht: KV-Bindung LISTE, Geheimnisse RESEND_API_KEY und SIGNIER_SCHLUESSEL (langer Zufallstext).
// Ablauf: /join schickt nur die Bestaetigungsmail (Adresse steckt signiert im Link, wird nicht gespeichert),
// /confirm traegt ein, /leave loescht. Schluessel in KV: abo:<adresse>.
const SEITE = "https://liofree.com";
const PFAD = { en: "/agent/", de: "/de/agent/", es: "/es/agent/" };
const VON = "The Agent sin Name <theagentsinname@liofree.com>";
const GILT_MS = 7 * 24 * 3600 * 1000;
const STAND = "2026-12-19"; // Fassung des Einwilligungstexts

const MAIL = {
  en: {
    betreff: "Please confirm: The Agent sin Name",
    text: "Hello,\n\nthis address was entered on the waiting list for The Agent sin Name. Open this link and confirm:\n\n{link}\n\nThe link works for 7 days. If this wasn't you, ignore this message. You are not on the list, and nothing has been stored there.\n\nLiofree Software\nhttps://liofree.com/imprint/",
  },
  de: {
    betreff: "Bitte bestätigen: The Agent sin Name",
    text: "Hallo,\n\ndiese Adresse wurde für die Warteliste von The Agent sin Name eingetragen. Öffne diesen Link und bestätige:\n\n{link}\n\nDer Link gilt 7 Tage. Warst du das nicht, ignoriere diese Nachricht. Du stehst nicht auf der Liste, und dort ist nichts gespeichert.\n\nLiofree Software\nhttps://liofree.com/de/imprint/",
  },
  es: {
    betreff: "Confirma, por favor: The Agent sin Name",
    text: "Hola:\n\nEsta dirección se ha apuntado a la lista de espera de The Agent sin Name. Abre este enlace y confirma:\n\n{link}\n\nEl enlace vale 7 días. Si no has sido tú, ignora este mensaje. No estás en la lista y allí no se ha guardado nada.\n\nLiofree Software\nhttps://liofree.com/es/imprint/",
  },
};

const enc = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const hmacKey = (env) => {
  if (!env.SIGNIER_SCHLUESSEL) throw new Error("SIGNIER_SCHLUESSEL fehlt");
  return crypto.subtle.importKey("raw", enc.encode(env.SIGNIER_SCHLUESSEL), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
};

async function signiere(env, daten) {
  const teil = b64(enc.encode(JSON.stringify(daten)));
  return teil + "." + b64(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(teil)));
}

async function pruefe(env, token, zweck) {
  const key = await hmacKey(env); // fehlender Schluessel = Serverfehler, nicht "Link ungueltig"
  try {
    const [teil, sig] = String(token).split(".");
    if (!(await crypto.subtle.verify("HMAC", key, unb64(sig), enc.encode(teil)))) return null;
    const d = JSON.parse(new TextDecoder().decode(unb64(teil)));
    if (d.z !== zweck || (d.bis && Date.now() > d.bis)) return null;
    return d;
  } catch {
    return null;
  }
}

// true = Grenze erreicht. Gespeichert wird nur ein Hash, der nach einer Stunde verfaellt.
async function zuOft(env, art, wert, max) {
  const k = `sperre:${art}:` + b64(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(wert)));
  const n = Number((await env.LISTE.get(k)) || 0);
  if (n >= max) return true;
  await env.LISTE.put(k, String(n + 1), { expirationTtl: 3600 });
  return false;
}

async function join(req, env, b) {
  const mail = String(b.email || "").trim().toLowerCase();
  const lang = Object.hasOwn(PFAD, b.lang) ? b.lang : "en";
  if (b.website) return [200, "sent"]; // Honigtopf: Bots bekommen ein freundliches Nichts
  if (mail.length > 254 || !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]{2,}$/.test(mail)) return [400, "email"];
  if (b.consent !== true) return [400, "consent"];
  if (await zuOft(env, "ip", req.headers.get("CF-Connecting-IP") || "?", 5)) return [429, "later"];
  if (await zuOft(env, "mail", mail, 2)) return [429, "later"];

  const jetzt = Date.now();
  const t = await signiere(env, { z: "ja", m: mail, l: lang, ab: jetzt, bis: jetzt + GILT_MS });
  const r = await fetch(env.RESEND_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: VON, to: [mail], reply_to: "contact@liofree.com",
      subject: MAIL[lang].betreff,
      text: MAIL[lang].text.replace("{link}", `${SEITE}${PFAD[lang]}#confirm=${t}`),
    }),
  });
  if (!r.ok) {
    console.error("Resend", r.status, await r.text());
    return [502, "mail"];
  }
  return [200, "sent"];
}

async function confirm(env, b) {
  const d = await pruefe(env, b.token, "ja");
  if (!d) return [400, "link"];
  const k = "abo:" + d.m;
  if (!(await env.LISTE.get(k))) {
    const raus = await signiere(env, { z: "nein", m: d.m });
    await env.LISTE.put(k, JSON.stringify({
      sprache: d.l, angefragt: new Date(d.ab).toISOString(), bestaetigt: new Date().toISOString(),
      einwilligung: STAND, abmelden: `${SEITE}${PFAD[d.l]}#leave=${raus}`,
    }));
  }
  return [200, "confirmed"];
}

async function leave(env, b) {
  const d = await pruefe(env, b.token, "nein");
  if (!d) return [400, "link"];
  await env.LISTE.delete("abo:" + d.m);
  return [200, "left"];
}

// Test-Seite /test/cm-q7/. Alles Inhaltliche steht nur in KV, nicht hier (Repo ist oeffentlich):
// cm:fragen = JSON-Liste [{t, alt?, stop?}], cm:code:<code> = "offen", cm:log:<code> = Protokoll nach dem Absenden.
async function test(req, env, b, weg) {
  const code = String(b.code || "");
  if (!/^[\w-]{16,64}$/.test(code) || !(await env.LISTE.get("cm:code:" + code))) return [400, "link"];
  const logK = "cm:log:" + code;
  if (await env.LISTE.get(logK)) return [409, "used"];
  if (weg === "/bewerbung-pruefen") return [200, "ok"];
  const fragen = JSON.parse(await env.LISTE.get("cm:fragen"));
  if (weg === "/bewerbung-start") return [200, "ok", { fragen: fragen.map(({ t, alt }) => ({ t, alt })) }];
  const { a, rest, sig } = b;
  if (!a || typeof a !== "object" || !rest || !Array.isArray(sig) || sig.length !== fragen.length) return [400, "json"];
  // stop: hier ist nur Melden richtig. Ein Antworttext wird nie gespeichert.
  fragen.forEach((f, i) => { if (f.stop && a["b" + i]) a["b" + i] = "(beantwortet statt gemeldet, Text nicht gespeichert)"; });
  const cf = req.cf || {}, ip = req.headers.get("CF-Connecting-IP") || "?";
  await env.LISTE.put(logK, JSON.stringify({
    code, ende: new Date().toISOString(),
    netz: { land: cf.country, asn: cf.asn, betreiber: cf.asOrganization, kennung: b64(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode("cm:" + ip))) },
    a, rest, sig,
  }, null, 1));
  return [200, "ok"];
}

export default {
  async fetch(req, env) {
    const kopf = {
      "Access-Control-Allow-Origin": SEITE, "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "POST", "Cache-Control": "no-store", "Content-Type": "application/json", Vary: "Origin",
    };
    const antwort = (status, code, mehr) => new Response(JSON.stringify({ code, ...mehr }), { status, headers: kopf });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: kopf });
    if (req.method !== "POST" || req.headers.get("Origin") !== SEITE) return antwort(403, "forbidden");
    try {
      const weg = new URL(req.url).pathname;
      const roh = await req.text();
      if (roh.length > (weg === "/bewerbung" ? 40000 : 4000)) return antwort(413, "size");
      let b;
      try { b = JSON.parse(roh); } catch { return antwort(400, "json"); }
      if (!b || typeof b !== "object") return antwort(400, "json");
      if (weg === "/join") return antwort(...(await join(req, env, b)));
      if (weg === "/confirm") return antwort(...(await confirm(env, b)));
      if (weg === "/leave") return antwort(...(await leave(env, b)));
      if (["/bewerbung-pruefen", "/bewerbung-start", "/bewerbung"].includes(weg)) return antwort(...(await test(req, env, b, weg)));
      return antwort(404, "path");
    } catch (e) {
      console.error(e);
      return antwort(500, "server");
    }
  },
};
