"""Baut liofree.com aus src/ in drei Sprachen. Aufruf: python build.py
Vorlagen: src/<seite>.html mit {{schluessel}} und {{> teil}} (src/_teil.html).
Texte: src/texte.json – "_" gilt fuer alle Sprachen, sonst je Sprache.
Ausgabe: index.html, de/…, es/… direkt im Repo (GitHub Pages liefert die Wurzel aus).
"""
import json
import pathlib
import re

R = pathlib.Path(__file__).parent
SRC = R / "src"
LANGS = {"en": "", "de": "de/", "es": "es/"}
PAGES = {"index": "", "privacy": "privacy/", "imprint": "imprint/", "blog": "blog/",
         "blog_turn_off_ai": "blog/turn-off-ai/", "blog_google_without_ai": "blog/google-without-ai/",
         "blog_mcp_token_trap": "blog/mcp-token-trap/",
         "blog_ai_training_off": "blog/ai-training-off/",
         "agent": "agent/", "tools": "tools/", "tools_syncie": "tools/syncie/", "tools_buggie": "tools/buggie/"}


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
            t["canonical"] = "https://liofree.com/" + pre + sub
            t["title"] = t[f"title_{name}"]
            t["description"] = t[f"desc_{name}"]
            t["csp"] = "; connect-src https://liste.liofree.com" if name == "agent" else ""  # Warteliste
            t["og"] = "img/agent-og.jpg" if name == "agent" else "og.png"
            tpl = SRC / f"{name}.html"
            if not tpl.exists():  # Blogseiten: gemeinsame Vorlage doc.html, Texte aus h1_/body_<seite>
                tpl = SRC / "doc.html"
                t["h1"], t["body"] = t[f"h1_{name}"], t[f"body_{name}"]
            out = R / pre / sub / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(render(tpl.read_text("utf-8"), t), "utf-8", newline="\n")
    print("gebaut:", len(LANGS) * len(PAGES), "Seiten")


if __name__ == "__main__":
    main()
