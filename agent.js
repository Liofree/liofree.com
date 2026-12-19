// /agent: Namensfeld (bleibt im Browser) und Warteliste (worker/liste.js).
const $ = (id) => document.getElementById(id);

const name = $("a-name"), echo = $("a-echo"), wunsch = $("a-wunsch");
function taufen() {
  const n = wunsch.value.trim();
  name.textContent = n || name.dataset.leer;
  echo.textContent = n ? echo.dataset.voll.replace("%s", () => n) : echo.dataset.leer;
}
wunsch.addEventListener("input", taufen);
$("taufe").addEventListener("submit", (e) => { e.preventDefault(); wunsch.blur(); });
taufen();

const form = $("eintrag"), status = $("a-status"), antwort = $("antwort"), intro = $("a-intro");
const mail = $("a-mail"), ja = $("a-ja");
form.hidden = false;

function sage(code, fehler) {
  status.textContent = status.dataset[code] || status.dataset.fail;
  status.classList.toggle("fehler", !!fehler);
}

async function sende(weg, daten) {
  try {
    const r = await fetch(form.dataset.api + weg, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(daten), signal: AbortSignal.timeout(15000),
    });
    return { ok: r.ok, code: (await r.json()).code };
  } catch {
    return { ok: false, code: "fail" };
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const mailOk = mail.value.trim() !== "" && mail.checkValidity();
  mail.setAttribute("aria-invalid", String(!mailOk));
  ja.setAttribute("aria-invalid", String(!ja.checked));
  if (!mailOk) { sage("email", true); mail.focus(); return; }
  if (!ja.checked) { sage("consent", true); ja.focus(); return; }
  const knopf = form.querySelector("button");
  knopf.disabled = true;
  sage("busy");
  const r = await sende("/join", {
    email: mail.value.trim(), consent: true, website: form.elements.website.value, lang: document.documentElement.lang,
  });
  knopf.disabled = false;
  sage(r.code, !r.ok);
  if (r.ok) { form.hidden = true; intro.hidden = true; }
});

// Links aus den Mails: #confirm=… und #leave=… Erst der Klick loest etwas aus, damit Mail-Scanner nichts bestaetigen.
function ausLink() {
  const m = location.hash.match(/^#(confirm|leave)=([\w.-]+)$/);
  if (!m) return;
  history.replaceState(null, "", location.pathname);
  const [, weg, token] = m;
  const knopf = antwort.querySelector("button");
  form.hidden = true;
  intro.hidden = true;
  antwort.hidden = false;
  knopf.textContent = knopf.dataset[weg];
  sage("ask" + weg);
  knopf.onclick = async () => {
    knopf.disabled = true;
    sage("busy");
    const r = await sende("/" + weg, { token });
    knopf.disabled = false;
    sage(r.code, !r.ok);
    if (r.ok || r.code === "link") antwort.hidden = true;
    if (r.code === "link" && weg === "confirm") form.hidden = false;
  };
  $("liste").scrollIntoView();
}
addEventListener("hashchange", ausLink);
ausLink();
