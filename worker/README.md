# Warteliste The Agent sin Name

`liste.js` ist ein Cloudflare Worker (Gratistarif) hinter `https://liste.liofree.com`. Einrichten:

1. Cloudflare, Storage & Databases, KV: Namespace `agent-liste` anlegen.
2. Workers: neuen Worker `agent-liste` anlegen, Inhalt von `liste.js` einfügen, veröffentlichen.
3. Im Worker unter Settings:
   - KV-Bindung `LISTE` auf `agent-liste`
   - Secret `RESEND_API_KEY`: Schlüssel aus Resend, nur mit Senderecht
   - Secret `SIGNIER_SCHLUESSEL`: langer Zufallstext (danach nicht mehr ändern, sonst gelten alte Abmeldelinks nicht mehr)
   - Custom Domain `liste.liofree.com`
4. Einmal mit einer eigenen Adresse eintragen, bestätigen und in KV nachsehen.

Einträge stehen in KV unter `abo:<adresse>`, samt Abmeldelink (`abmelden`). Dieser Link gehört in jede Neuigkeiten-Mail.
Ändert sich der Einwilligungstext, `STAND` in `liste.js` anpassen.
