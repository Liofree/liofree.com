"""Baut liofree.com aus src/ in drei Sprachen. Aufruf: python build.py
Vorlagen: src/<seite>.html mit {{schluessel}} und {{> teil}} (src/_teil.html).
Texte: src/texte.json – "_" gilt fuer alle Sprachen, sonst je Sprache.
Ausgabe: index.html, de/…, es/… direkt im Repo (GitHub Pages liefert die Wurzel aus),
dazu sitemap.xml, llms.txt und Weiterleitungen von den alten /blog/-Adressen.
"""
import json
import pathlib
import re

R = pathlib.Path(__file__).parent
SRC = R / "src"
SITE = "https://liofree.com/"
LANGS = {"en": "", "de": "de/", "es": "es/"}
# Anleitungen: Seitenname -> (Pfad unter guides/, Rubrik off|build|biz, getestet am). Texte: title_/desc_/h1_/body_<name>.
GUIDES = {
    "blog_turn_off_ai": ("turn-off-ai", "off", "2026-12-07"),
    "blog_google_without_ai": ("google-without-ai", "off", "2026-12-07"),
    "blog_ai_training_off": ("ai-training-off", "off", "2026-12-21"),
    "blog_mcp_token_trap": ("mcp-token-trap", "build", "2026-12-13"),
    "blog_ai_or_script": ("ai-or-script", "biz", "2026-12-21"),
    "blog_ai_builder_shuts_down": ("ai-builder-shuts-down", "build", "2026-12-23"),
    "blog_ai_ready_website": ("ai-ready-website", "biz", "2026-12-26"),
}
GEPRUEFT = {"blog_ai_builder_shuts_down", "blog_ai_or_script"}  # aus Quellen recherchiert: "Geprueft am" statt "Getestet am"
STAND = {"blog_ai_ready_website"}  # Einordnung und Meinung: nur "Stand" (Ben 26.12.2026)
PAGES = {"index": "", "guides": "guides/",
         **{name: f"guides/{g[0]}/" for name, g in GUIDES.items()},
         "tools": "tools/", "tools_syncie": "tools/syncie/", "tools_buggie": "tools/buggie/",
         "agent": "agent/", "about": "about/", "privacy": "privacy/", "imprint": "imprint/"}
ALT = {"blog/": "guides/", **{f"blog/{g[0]}/": f"guides/{g[0]}/" for g in GUIDES.values()}}  # Blog hiess bis 21.12.2026 so
ORG = {"@type": "Organization", "@id": SITE + "#org", "name": "Liofree Software", "url": SITE,
       "logo": SITE + "og.png", "slogan": "Quiet tools. Real impact.",
       "founder": {"@id": SITE + "about/#ben"}, "sameAs": ["https://github.com/Liofree", "https://ko-fi.com/liofree"]}

KONTAKT = {"email": "contact@liofree.com", "address": {  # nur im Impressum, dort steht beides sichtbar
    "@type": "PostalAddress", "streetAddress": "Calle Padre Esteban 29", "postalCode": "38611",
    "addressLocality": "Granadilla de Abona", "addressRegion": "Santa Cruz de Tenerife", "addressCountry": "ES"}}


def person(pre):
    return {"@type": "Person", "@id": SITE + "about/#ben", "name": "Benjamin Bertl", "url": SITE + pre + "about/",
            "worksFor": {"@id": SITE + "#org"}}


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False) + "</script>"


def datum(iso, t):
    j, m, d = iso.split("-")
    monat = t["monate"].split()[int(m) - 1]
    return {"en": f"{int(d)} {monat} {j}", "de": f"{int(d)}. {monat} {j}", "es": f"{int(d)} de {monat} de {j}"}[t["lang"]]


def text(html):
    return re.sub(r"<[^>]+>", "", html).replace("&amp;", "&")


def render(html, t):
    html = re.sub(r"\{\{>\s*(\w+)\}\}", lambda m: (SRC / f"_{m[1]}.html").read_text("utf-8"), html)
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: t[m[1]], html)  # fehlender Schluessel = KeyError, gewollt
    html = re.sub(r"\{\{(\w+)\}\}", lambda m: t[m[1]], html)  # Texte duerfen selbst {{pre}} usw. enthalten
    assert "{{" not in html, "Platzhalter uebrig"
    return html


def main():
    texte = json.loads((SRC / "texte.json").read_text("utf-8"))
    for lang, pre in LANGS.items():
        for name, sub in PAGES.items():
            t = {**texte["_"], **texte[lang], "lang": lang, "pre": "/" + pre}
            t |= {f"href_{l}": "/" + p + sub for l, p in LANGS.items()}
            t |= {f"cur_{l}": ' aria-current="true"' if l == lang else "" for l in LANGS}
            t["canonical"] = SITE + pre + sub
            t["title"] = t[f"title_{name}"]
            t["description"] = t[f"desc_{name}"]
            t["csp"] = "; connect-src https://liste.liofree.com" if name == "agent" else ""  # Warteliste
            t["og"] = "img/agent-og.jpg" if name == "agent" else "og.png"
            t["ld"], t["byline"] = "", ""
            tpl = SRC / f"{name}.html"
            if not tpl.exists():  # Textseiten: gemeinsame Vorlage doc.html, Texte aus h1_/body_<seite>
                tpl = SRC / "doc.html"
                t["h1"], t["body"] = t[f"h1_{name}"], t[f"body_{name}"]
            if name in GUIDES:
                slug, rub, iso = GUIDES[name]
                t["byline"] = (f'<p class="byline">{t["by"]} <a href="/{pre}about/">Benjamin Bertl</a> · '
                               f'{t["asof" if name in STAND else "checked" if name in GEPRUEFT else "tested"]} <time datetime="{iso}">{datum(iso, t)}</time></p>')
                t["ld"] = ld({"@context": "https://schema.org", "@graph": [
                    {"@type": "Article", "headline": text(t["h1"]), "description": t["description"], "inLanguage": lang,
                     "datePublished": iso, "dateModified": iso, "url": t["canonical"], "mainEntityOfPage": t["canonical"],
                     "articleSection": text(t["rub_" + rub]), "author": person(pre), "publisher": {"@id": SITE + "#org"}},
                    ORG,
                    {"@type": "BreadcrumbList", "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Liofree", "item": SITE + pre},
                        {"@type": "ListItem", "position": 2, "name": text(t["h1_guides"]), "item": SITE + pre + "guides/"},
                        {"@type": "ListItem", "position": 3, "name": text(t["h1"]), "item": t["canonical"]}]}]})
            if name == "about":
                t["ld"] = ld({"@context": "https://schema.org", "@graph": [
                    {"@type": "ProfilePage", "url": t["canonical"], "inLanguage": lang, "mainEntity": {"@id": SITE + "about/#ben"}},
                    person(pre), ORG]})
            if name == "imprint":
                sichtbar = t["anschrift"] + t["mail"]
                assert all(w in sichtbar for k, w in {**KONTAKT, **KONTAKT["address"]}.items()
                           if k not in ("address", "@type", "addressCountry")), "Strukturdaten weichen vom Impressum ab"
                t["ld"] = ld({"@context": "https://schema.org", "@graph": [{**ORG, **KONTAKT}, person(pre)]})
            out = R / pre / sub / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(render(tpl.read_text("utf-8"), t), "utf-8", newline="\n")
        for alt, neu in ALT.items():  # GitHub Pages kann keine Server-Weiterleitung: Meta-Refresh + canonical
            ziel = SITE + pre + neu
            out = R / pre / alt / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(f'<!doctype html>\n<html lang="{lang}">\n<head>\n<meta charset="utf-8">\n'
                           f'<title>Liofree</title>\n<link rel="canonical" href="{ziel}">\n'
                           f'<meta http-equiv="refresh" content="0; url={ziel}">\n</head>\n'
                           f'<body><p><a href="{ziel}">{ziel}</a></p></body>\n</html>\n', "utf-8", newline="\n")
    sitemap()
    llms(texte)
    print("gebaut:", len(LANGS) * len(PAGES), "Seiten,", len(LANGS) * len(ALT), "Weiterleitungen")


def sitemap():
    zeilen = ['<?xml version="1.0" encoding="UTF-8"?>',
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for sub in PAGES.values():
        alts = "".join(f'<xhtml:link rel="alternate" hreflang="{l}" href="{SITE}{p}{sub}"/>' for l, p in LANGS.items())
        zeilen += [f"<url><loc>{SITE}{p}{sub}</loc>{alts}</url>" for p in LANGS.values()]
    (R / "sitemap.xml").write_text("\n".join(zeilen + ["</urlset>"]) + "\n", "utf-8", newline="\n")


def llms(texte):
    """Kurzuebersicht fuer KI-Suchen (llmstxt.org), englisch, Sprachfassungen unter /de/ und /es/."""
    t = {**texte["_"], **texte["en"]}
    z = ["# Liofree", "",
         "> " + text(t["hero_lead"]) + " Liofree publishes guides, tested or checked against sources, on turning AI off, building with AI and using "
         "AI in a small business, and makes small Windows tools that work without AI. Author: Benjamin Bertl. "
         "Every page also exists in German (/de/) and Spanish (/es/).", ""]
    for rub in ("off", "build", "biz"):
        z += [f"## Guides: {text(t['rub_' + rub])}", ""]
        z += [f"- [{text(t['h1_' + n])}]({SITE}guides/{g[0]}/): {t['desc_' + n]} {'As of' if n in STAND else 'Checked' if n in GEPRUEFT else 'Tested'} {g[2]}."
              for n, g in GUIDES.items() if g[1] == rub]
        z.append("")
    z += ["## Tools (no AI)", "",
          f"- [Syncie]({SITE}tools/syncie/): {t['desc_tools_syncie']}",
          f"- [Buggie]({SITE}tools/buggie/): {t['desc_tools_buggie']}",
          f"- [SpeechPilot](https://speechpilot.vip/en/): {t['sp_tag']} {t['sp_text']}", "",
          "## About", "",
          f"- [All guides]({SITE}guides/): {t['desc_guides']}",
          f"- [About the author]({SITE}about/): {t['desc_about']}",
          f"- [The Agent sin Name]({SITE}agent/): {t['desc_agent']}", ""]
    (R / "llms.txt").write_text("\n".join(z), "utf-8", newline="\n")


if __name__ == "__main__":
    main()
