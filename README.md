<div align="center">

<img src="screenshots/logo.jpg" alt="C.T.H.U.L.H.U. Logo" width="160" style="border-radius: 50%;" />
<p>...</p>
<img src="screenshots/cthulhu-3.0.0-banner.webp" alt="C.T.H.U.L.H.U. Version 3.0.0 – Das Chaos hat einen neuen Gegner. Dein Bluesky-Toolkit aus der Tiefe." width="800" />

# C.T.H.U.L.H.U.

### **C**leanup **T**ool for **H**eavy **U**nblocks, **L**ist **H**andling & **U**ser-**S**ifting

*Eine lokale Suite zur selbstbestimmten Verwaltung von Bluesky-Konten – als Desktop-App für Windows und Linux oder im Browser*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-3.0.0-brightgreen.svg)](https://github.com/kolkrabeofdoom/CTHULHU/releases)
[![Platform](https://img.shields.io/badge/platform-Bluesky%20%2F%20AT%20Protocol-0085ff.svg)](https://bsky.app)
[![Desktop](https://img.shields.io/badge/desktop-Windows%20%7C%20Linux%20(Tauri%202)-5eead4.svg)](#-desktop-app-für-windows-und-linux)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/tests-168%20passing-10b981.svg)](#-tests--qualitätssicherung)

</div>

---

> **C.T.H.U.L.H.U.** ist ein selbstgehostetes Web-Tool für Menschen, die ihre Bluesky-Moderation, Kontakte, Feeds und Listen selbst verwalten möchten. Die Anwendung läuft lokal, spricht direkt mit dem gewählten PDS beziehungsweise den Bluesky-XRPC-Diensten und betreibt weder Tracking noch einen eigenen Vermittlungsdienst. Der kosmische Schrecken bleibt damit im Browser, wo er hingehört.

---

## ✨ Die Module im Überblick

| Modul | Beschreibung |
|---|---|
| 🛡️ **Block-Entferner** | Blockliste durchsuchen, analysieren, sichern, wiederherstellen und kontrolliert bereinigen – einschließlich Phantom-Erkennung und Umwandlung in Stummschaltungen |
| 🚫 **Massen-Blocker** | Einzelne Konten, Follower eines Profils oder Reaktionen auf einen Beitrag laden, schützen, filtern, blockieren oder in Listen übernehmen |
| 👥 **Follower-Abgleich** | Follower und gefolgte Konten vergleichen, Nicht-Mutuals untersuchen, Kontakte kopieren, importieren, exportieren und verwalten |
| 🔍 **Überlappungs-Finder** | Gemeinsame Follower von zwei oder drei Profilen berechnen, Beziehungen prüfen und ausgewählten Konten folgen |
| 👻 **Geister-Auditor** | Konten anhand konfigurierbarer, erklärbarer Hinweise untersuchen und manuelle Bewertungen dauerhaft festhalten |
| 💬 **Interaktions-Auditor** | Antworten auf eigene Beiträge nach nachvollziehbaren Spam-Mustern filtern und ausgewählte Konten blockieren oder abonnieren |
| 🗂️ **Listen-Manager** | Kurations- und Moderationslisten laden, vergleichen, klonen, verschmelzen, sichern, importieren, abonnieren und als Starter Pack verwenden |
| 📺 **Timeline-Filter** | Home- oder Autoren-Feed nach Repost- und Zitat-Aktivität gruppieren und ausgewählte Konten stummschalten |
| 📜 **Verlauf & Whitelist** | Schutzkontakte manuell oder über Interaktionssignale pflegen, sichern und Massenaktionen kontrolliert rückgängig machen |

Alle Konto-Massenaktionen laufen seit Version 2.3.0 durch eine gemeinsame Vorschau mit Schutzregeln und wiederaufnehmbarer Warteschlange. Listenoperationen wie Klonen oder Verschmelzen behalten ihre jeweils eigene, spezialisierte Steuerung.

---

## 🐙 Neu in Version 3.0.0

- **Desktop-App für Windows und Linux:** C.T.H.U.L.H.U. läuft als eigenständiges Programm mit Installer bzw. Paket (Tauri 2). Kein Node.js, kein Terminal, kein Browser-Tab.
- **Angemeldet bleiben, ohne Passwort zu speichern:** Die Desktop-App legt auf Wunsch nur die Sitzung im Anmeldetresor des Systems ab (Windows-Anmeldeinformations-Manager bzw. GNOME Schlüsselbund oder KWallet) und meldet sich beim nächsten Start selbst an.
- **Umzug in die App:** Whitelist, Verlauf, Bewertungen und Einstellungen lassen sich als Datei sichern und in der App (oder auf einem anderen Rechner) wieder einlesen.
- **Sicherheit:** Fremde Anzeigenamen, Profiltexte und Antworten können kein Markup mehr einschleusen. Gespeicherte Profile enthalten keine Passwörter mehr; Altbestände werden automatisch bereinigt. Abgelaufene Tokens werden erneuert, eine Content-Security-Policy sperrt fremde Skripte.
- **Aufgeräumter Unterbau:** Die frühere 8.000-Zeilen-Datei ist in Module je Arbeitsbereich zerlegt, mit Vite-Build, ESLint und lokal eingebundenen Schriften. Dabei sind zwei alte Fehler aufgefallen und behoben: Massen-Entfolgen im Listen-Manager brach am Ende ab, und neu geschützte Konten blieben ausgewählt.

---

## 🌊 Neu in Version 2.3.0

- **Gemeinsames Schutzcenter:** Schutzregeln für Whitelist, gegenseitige Kontakte, gefolgte Konten und eigene Follower lassen sich je Aktion konfigurieren.
- **Aktionsvorschau:** Vor jeder Konto-Massenaktion werden Ziele, Ausschlüsse und konkrete Schutzgründe angezeigt. Die Auswahl kann vor dem Start korrigiert werden.
- **Wiederaufnehmbare Warteschlange:** Fortschritt wird lokal nach Konto und PDS gespeichert. Verbindungsfehler pausieren den Auftrag, der aktuelle Kontostand wird vor dem Fortsetzen neu abgeglichen.
- **Sicherere Soft-Blocks:** Die beiden Schritte werden getrennt protokolliert. C.T.H.U.L.H.U. entfernt nur den selbst erzeugten temporären Block und lässt bestehende Blocks unangetastet.
- **Erklärbarer Geister-Auditor:** Konfigurierbare Schwellen, sichtbare Messwerte, sauber behandelte unbekannte Daten und dauerhafte Markierungen als unauffällig ersetzen pauschale Urteile.
- **Änderungsverlauf für Moderationslisten-Abos:** Vollständige Momentaufnahmen zeigen spätere Zugänge und Abgänge; eigene Kontakte werden mit ihrem Schutzgrund hervorgehoben.
- **Zeitlich begrenzte Stummschaltungen:** Ein Tag, eine Woche oder ein eigener Termin; die Aufhebung wird lokal vorgemerkt und bei geöffneter App oder nach der nächsten Anmeldung geprüft.
- **Barrierearme Ansicht:** Ruhige Darstellung, hoher Kontrast, reduzierte Bewegung, drei Textgrößen, kompakte Kontolisten, Sprunglink und vollständige Tastatursteuerung der Tabs.
- **Interaktives Fehlerlabor:** Der Demo-Modus kann Verbindungsabbruch, abgelaufene Sitzung, Ratenlimit und Server-Zeitüberschreitung reproduzierbar simulieren.

---

## 📸 Screenshots

### Hauptoberfläche – Block-Entferner

![Hauptoberfläche](screenshots/main-interface.png)

*Blockliste, Statistik, Auswahlwerkzeuge, Backups und Whitelist-Schutz in einer Ansicht. Das Schutzcenter aus Version 2.3.0 ergänzt diese Oberfläche oberhalb der Module.*

---

### 👻 Geister-Auditor – erklärbare Kontoanalyse

![Geister-Auditor](screenshots/ghost-auditor.png)

*Der Auditor zeigt Profil- und Aktivitätsdaten. Version 2.3.0 ergänzt konfigurierbare Kriterien, Begründungen, Ergebnisfilter und manuelle Bewertungen.*

---

### 📺 Timeline-Filter – Repost- und Zitat-Analyse

![Timeline-Filter](screenshots/timeline-filter.png)

*Beiträge werden nach Konto gruppiert. Repost-Anteil und Zitat-Anzahl bleiben sichtbar, bevor eine Stummschaltung ausgewählt wird.*

---

### 📜 Verlauf & Whitelist – Schutz und Undo

![Verlauf & Whitelist](screenshots/history-whitelist.png)

*Interaktionsbasierte Vorschläge, manuelle Schutzkontakte, Backup und Aktionsverlauf teilen sich einen Arbeitsbereich.*

---

## 🧠 Feature-Deep-Dives & EPK-Prozessdiagramme

### 🛡️ Block-Entferner (Bulk Unblock)

Importiere und verwalte die Blockliste eines Bluesky-Kontos:

- **Vollständiger Repository-Abruf:** Block-Datensätze werden paginiert vom PDS geladen und mit sichtbaren Profildaten zusammengeführt.
- **Phantom-Erkennung:** Repository-Einträge ohne auflösbares Profil bleiben sichtbar und können gezielt ausgewählt werden.
- **Suche, Sortierung und Zeiträume:** Nach Handle oder Namen suchen, chronologisch oder alphabetisch sortieren und Blocks aus 24 Stunden, 48 Stunden oder einem eigenen Zeitraum markieren.
- **Whitelist-Schutz:** Manuell geschützte Konten werden hervorgehoben und von passenden Massenaktionen ausgeschlossen.
- **Block-Analyse:** Der Verlauf der geladenen Blocks lässt sich zeitlich untersuchen.
- **Entblocken und Bereinigen:** Einzelne, ausgewählte oder alle ausführbaren Blocks sowie ungültige Profile bearbeiten.
- **Block in Mute umwandeln:** Zuerst stummschalten, danach den Block entfernen – inklusive Vorschau und optionalem Ablaufzeitpunkt.
- **Backup und Wiederherstellung:** JSON- und CSV-Export; Import aus JSON, CSV oder TXT mit Handle-Auflösung und Abgleich bereits vorhandener Blocks.
- **Listenwerkzeuge:** Ausgewählte Konten als Bluesky-Liste anlegen oder eine bestehende Liste als Auswahlquelle verwenden.
- **Simulationsmodus:** Der Ablauf wird ausgeführt und protokolliert, ohne Kontoänderungen zu senden.

#### EPK-Prozessdiagramm

```mermaid
flowchart TD
    E1{{Konto angemeldet}} --> F1(Block-Datensätze vollständig laden)
    F1 --> E2{{Blockliste und Phantom-Einträge sichtbar}}
    E2 --> F2(Konten filtern und auswählen)
    F2 --> F3(Aktionsvorschau und Schutzregeln prüfen)
    F3 --> E3{{Ausführbare Auswahl bestätigt}}
    E3 --> F4(Warteschlange dauerhaft speichern)
    F4 --> F5(Konten nacheinander abgleichen und bearbeiten)
    F5 --> E4{{Auftrag abgeschlossen oder sicher pausiert}}
    E4 --> F6(Ergebnis und Undo-Verlauf aktualisieren)
```

---

### 🚫 Massen-Blocker (Bulk Blocker)

Das Modul sammelt Kandidaten aus mehreren Quellen und schützt bestehende soziale Beziehungen:

- Einzelnes Handle oder DID auflösen und blockieren.
- Follower eines beliebigen Profils seitenweise oder vollständig laden.
- Reaktionen auf einen Bluesky-Beitrag über dessen URL laden.
- Nach Handle, Anzeigename und Beziehungsstatus filtern.
- Whitelist, Mutuals, eigene Follower und gefolgte Konten erkennen und entsprechend den Schutzregeln ausschließen.
- Auswahl oder alle ausführbaren Kandidaten durch die gemeinsame Vorschau blockieren.
- Kandidaten in eine vorhandene Liste übernehmen oder als neue Liste speichern.
- Erfolgreiche echte Aktionen in den zentralen Verlauf übernehmen.

---

### 👥 Follower-Abgleich (Follower Comparison)

Vergleiche Beziehungen und pflege Kontakte mit mehreren Arbeitsweisen:

- **Follower kopieren:** Follower eines Zielprofils laden und ausgewählten Konten folgen.
- **Unfollow-Cleaner:** Eigene gefolgte Konten analysieren und Nicht-Mutuals kontrolliert entfolgen.
- **Beziehungs-Badges:** Gegenseitig, folge ich, folgt mir, blockiert oder ohne Beziehung.
- **Filter:** Beziehung, Profilqualität, Bio, Name und Handle.
- **Paginierung:** Weitere Seiten oder den vollständigen verfügbaren Bestand laden.
- **Export und Import:** Ergebnisse als JSON oder CSV sichern und eigene Listen aus Dateien einlesen.
- **Listenübernahme:** Ausgewählte Konten einer vorhandenen Bluesky-Liste hinzufügen.
- **Sichere Massenaktionen:** Folgen und Entfolgen verwenden Vorschau, Schutzregeln, lokale Queue und Undo-Verlauf.

---

### 🔍 Nischen- & Überlappungs-Finder (Niche Overlap Finder)

Entdecke geteilte Communities zwischen zwei oder drei Profilen:

- Bis zu drei Handles als Vergleichsquellen verwenden.
- Follower-DIDs der Quellen laden und mathematisch schneiden.
- Gemeinsame Konten nach Profiltext durchsuchen.
- Bestehende Beziehungen und Blocks anzeigen.
- Ausgewählten Konten über die gemeinsame Sicherheitsvorschau folgen.

Die Schnittmenge sagt, dass Konten denselben Profilen folgen. Sie sagt nicht, weshalb sie das tun oder ob sie eine homogene Gemeinschaft bilden. Mengenlehre ist nützlich; Hellsehen bleibt ein separates Paket.

---

### 👻 Geister-Auditor – erklärbare Kontoanalyse

Der Auditor liefert überprüfbare Hinweise statt automatischer Etiketten:

- **Konfigurierbare Kriterien:** Mindestzahl gefolgter Konten, Verhältnis zu eigenen Followern, Alter des letzten abrufbaren Feed-Eintrags und optionaler Hinweis auf ein leeres Profil.
- **Konkrete Begründungen:** Jede Karte nennt relevante Messwerte, überschrittene Schwellen und Aussagegrenzen.
- **Unbekannt bleibt unbekannt:** Fehlende oder fehlgeschlagene Daten werden nicht als null umgedeutet. Keine Beiträge beweisen weder Inaktivität noch Automatisierung.
- **Manuelle Bewertung:** Konten können lokal als unauffällig markiert werden. Hinweise bleiben sichtbar, das Konto zählt aber nicht mehr als Treffer und wird nicht für Soft-Blocks ausgewählt.
- **Dauerhafte Schutzwirkung:** Auch eine bereits gespeicherte Soft-Block-Warteschlange prüft die aktuelle manuelle Bewertung vor jedem Eintrag.
- **Ergebnisfilter:** Alle, Konten mit Hinweisen, manuell unauffällige Konten und unvollständige Datensätze; zusätzlich Volltextsuche.
- **Transparenter Umfang:** Die Abrufgrenze von 3.000 Konten wird bei Erreichen als Teilanalyse ausgewiesen.
- **Soft-Block:** Ein temporärer Block löst die Follower-Beziehung; der eigene temporäre Block wird danach wieder entfernt.

Ein Soft-Block kann entfernte Abonnements anderer Konten nicht wiederherstellen. Das ist eine Eigenschaft des sozialen Graphen, keine schlechte Laune des Kraken.

---

### 💬 Interaktions-Auditor (Spam Comment Scanner)

Untersuche Antworten auf eigene Beiträge:

- Die neuesten eigenen Beiträge laden und gezielt für die Prüfung auswählen.
- Antwort-Threads abrufen und beteiligte Konten zusammenführen.
- Textmuster für Link-, Krypto- und Kontakt-Spam wie `telegram`, `whatsapp`, `crypto` oder `dm me` als Hinweise markieren.
- Ergebnisse filtern und manuell auswählen.
- Ausgewählte Konten über die gemeinsame Vorschau blockieren oder abonnieren.

Die Muster sind Hinweise für eine menschliche Entscheidung und kein Wahrheitsministerium mit Regex-Abteilung.

---

### 🗂️ Listen-Manager (List Manager)

Verwalte eigene und abonnierte Kurations- und Moderationslisten:

- **Gruppierte Auswahl:** Eigene Kurationslisten, eigene Moderationslisten sowie abonnierte Block- und Mute-Listen getrennt darstellen.
- **Mitglieder laden:** Listeninhalte paginiert abrufen, durchsuchen und Beziehungen beziehungsweise Schutzstatus anzeigen.
- **Klonen und Verschmelzen:** Listen unter neuem Namen kopieren oder dedupliziert in eine andere eigene Liste übernehmen.
- **Starter Pack:** Aus einer eigenen Liste ein Bluesky-Starter-Pack erzeugen.
- **Backup und Wiederherstellung:** JSON- oder CSV-Export; JSON-, CSV- und TXT-Import als neue Liste oder Merge in eine bestehende Liste.
- **Listenvergleich:** Zwei Listen über ihre DIDs vergleichen und Zugänge beziehungsweise Abgänge im Grid hervorheben.
- **Externer Import:** Text-, CSV- oder JSON-Daten von einer angegebenen URL beziehungsweise einem GitHub Gist laden.
- **Abonnements:** Fremde Moderationslisten über URI oder Profil-Link als Mute- oder Blockliste abonnieren und wieder deabonnieren.
- **Massenaktionen:** Ausgewählte Listenmitglieder blockieren, stummschalten oder entfolgen; Schutzkontakte werden ausgeschlossen.
- **Deduplizierung:** Bereits vorhandene DIDs werden vor Listenoperationen erkannt, um unnötige API-Aufrufe zu vermeiden.

#### Änderungen abonnierter Moderationslisten

- Der erste vollständige Scan speichert eine lokale Vergleichsbasis, ohne einen künstlichen Änderungsfall zu erzeugen.
- Spätere Scans zeigen hinzugefügte und entfernte Konten als Nettodifferenz.
- Änderungen an Whitelist-Kontakten, Mutuals, gefolgten Konten und eigenen Followern nennen den jeweiligen Schutzgrund.
- Die letzten 20 Änderungsläufe je Liste werden nach Konto und PDS-Server getrennt gespeichert.
- Der vollständige lokale Stand kann als JSON exportiert werden; die Oberfläche begrenzt die Detailanzeige auf 200 Änderungen je Lauf.
- Eine Vergleichsbasis wird nur nach einem vollständigen Abruf ersetzt. Cursor-Schleifen, mehr als 50.000 Einträge sowie Netzwerk-, Konto- oder Speicherfehler lassen den alten Stand unverändert.
- Das Löschen des lokalen Verlaufs verändert keine Bluesky-Liste.

Die Prüfung erfolgt auf Anfrage und schreibt nichts an Bluesky. Änderungen zwischen zwei Scans erscheinen als Nettodifferenz. Wer kurz beitritt und vor dem nächsten Scan wieder verschwindet, bleibt Schrödingers Listenmitglied.

#### EPK-Prozessdiagramm

```mermaid
flowchart TD
    E1{{Moderationslisten-Abo ausgewählt}} --> F1(Alle Mitglieder paginiert laden)
    F1 --> E2{{Vollständige Momentaufnahme vorhanden}}
    E2 --> F2(Mit lokaler Basis vergleichen)
    F2 --> F3(Schutzkontakte kennzeichnen)
    F3 --> E3{{Zugänge und Abgänge erklärt}}
    E3 --> F4(Neue Basis und Verlauf lokal speichern)
```

---

### 📺 Timeline-Filter (Feed Sifter)

Analysiere die Zusammensetzung des eigenen Feeds:

- Home-Timeline oder eigenen Autoren-Feed laden.
- Beiträge nach Konto gruppieren.
- Anzahl der Beiträge, Reposts und Zitat-Posts darstellen.
- Repost-Anteil berechnen und Konten ab einem Anteil von 50 Prozent filtern.
- Konten mit hoher Zitat-Aktivität gesondert anzeigen.
- Ausgewählte Konten über die Sicherheitsvorschau stummschalten.
- Optional einen Ablaufzeitpunkt für neu gesetzte Stummschaltungen bestimmen.

---

### 📜 Verlauf & Whitelist (History & Smart Whitelist)

Schutzkontakte und Rücknahmen werden lokal verwaltet:

**Whitelist:**

- Handles oder DIDs manuell hinzufügen und entfernen.
- Interaktionsbasierte Vorschläge aus bis zu 80 Benachrichtigungen und Antworten unter bis zu 30 eigenen Beiträgen berechnen.
- Antworten, Erwähnungen, direkte Antworten, Likes, neue Follows und Reposts gewichten.
- Whitelist als JSON oder CSV exportieren und aus JSON beziehungsweise CSV importieren.
- Geschützte Konten in den Modulen hervorheben und über Aktionsregeln ausschließen.

**Massen-Aktions-Verlauf:**

- Bis zu 50 echte Massenaktionen lokal speichern.
- Ziele, Zeitpunkt und Aktionsart nachvollziehen.
- Blockieren, Entblocken, Folgen, Entfolgen und Stummschalten über die passende Gegenaktion zurücknehmen.
- Bei Soft-Blocks transparent darauf hinweisen, dass fremde Follower-Beziehungen nicht automatisch rekonstruiert werden können.
- Auch Undo-Aktionen zuerst durch die gemeinsame Vorschau und Schutzprüfung führen.

---

## 🛡️ Schutzcenter, Aktionsvorschau & Wiederaufnahme

Das Schutzcenter steht nach der Anmeldung oberhalb der Module:

1. **Schutzregeln je Aktion** festlegen. Whitelist, Mutuals, gefolgte Konten und eigene Follower können je Aktionsart geschützt werden.
2. In einem Modul Konten auswählen und die Massenaktion öffnen.
3. In der **Aktionsvorschau** Ziele, Schutzgründe und manuelle Ausschlüsse kontrollieren.
4. Den Auftrag sofort ausführen oder dauerhaft speichern und später starten.
5. Bei einer Unterbrechung **Abgleichen & fortsetzen** wählen. C.T.H.U.L.H.U. lädt Block- und Follow-Datensätze neu, bevor weitere Änderungen erfolgen.

Die gemeinsame Queue gilt für Blockieren, Block-Import, Entblocken, Folgen, Entfolgen, Soft-Block, Stummschalten, Aufheben einer Stummschaltung und die Umwandlung von Blocks in Mutes. Blockieren, Entblocken, Folgen und Entfolgen gehen in **Bündeln von bis zu 50 Konten** über `com.atproto.repo.applyWrites` an den Server, statt jedes Konto einzeln zu senden. Der Server führt ein Bündel ganz oder gar nicht aus. Schutzregeln werden vorher je Konto geprüft, Pausieren greift zwischen zwei Bündeln. Stummschaltungen und Soft-Blocks laufen weiter Konto für Konto, weil sie keine Repository-Einträge sind beziehungsweise zwei getrennt gesicherte Schritte brauchen. Alles bleibt speicher-, prüf- und wiederaufnehmbar.

Jeder Eintrag speichert eine eigene technische Kennung. Bereits vorhandene Records werden nicht doppelt erstellt; bereits entfernte Records werden nicht erneut gelöscht. Nach einer verlorenen Serverantwort prüft die Wiederaufnahme den tatsächlichen Repository-Stand. Pro Konto verhindert die Web-Locks-API konkurrierende Queues in mehreren Tabs.

### Ratenlimits

Bluesky begrenzt Schreibzugriffe pro Konto, beim offiziellen Server derzeit auf 5.000 Punkte pro Stunde und 35.000 pro Tag; ein Block oder Follow kostet 3 Punkte, das Löschen 1. Große Massenaktionen stoßen deshalb früher oder später an diese Grenze. C.T.H.U.L.H.U. geht damit so um:

- **Vorab bremsen:** Meldet der Server ein fast aufgebrauchtes Kontingent, wartet der nächste Schreibzugriff bis zur Freigabe, statt in einen Fehler zu laufen.
- **Abwarten statt abbrechen:** Antwortet der Server mit HTTP 429, wartet die App bis zur angegebenen Freigabe (ohne Zeitangabe schrittweise 1, 2, 5, 10 und 15 Minuten) und wiederholt die Anfrage. Ein abgelehnter Aufruf wurde vom Server nicht ausgeführt, die Wiederholung ist also sicher.
- **Sichtbar und abbrechbar:** Protokoll und Schutzcenter nennen die Uhrzeit, zu der es weitergeht. *Pausieren* bricht das Warten ab; der Auftrag bleibt wiederaufnehmbar.
- **Tageslimit:** Liegt die Freigabe mehr als etwa eine Stunde entfernt, pausiert der Auftrag mit Uhrzeit, statt die App stundenlang blockiert zu lassen.

Bündel zählen mit ihrer vollen Punktzahl: Ein Bündel aus 50 Blocks kostet 150 Punkte, die Vorab-Bremse wartet also, bis das ganze Bündel ins Kontingent passt. Auch das Befüllen von Listen (Import, Klonen, Zusammenführen, Starter Packs, Kandidaten- und Mute-Listen) läuft gebündelt statt mit vier parallelen Einzelanfragen. Die Kontingente gelten je Server getrennt. Die Zeitüberschreitung von 30 Sekunden gilt je Versuch, Wartezeiten zählen nicht dazu.

Die lokale Warteschlange enthält DIDs, Handles, Aktionsart und Fortschritt, jedoch keine Zugangsdaten. Ein Speicherfehler stoppt vor weiteren Kontoänderungen. Eine Simulation kann nicht als echte Aktion fortgesetzt werden.

---

## ⏳ Zeitlich begrenzte Stummschaltungen

Für **Stummschalten** und **Block in Stummschaltung umwandeln** stehen vier Varianten bereit:

- unbegrenzt,
- ein Tag,
- eine Woche,
- eigener zukünftiger Zeitpunkt.

Nur eine von C.T.H.U.L.H.U. neu gesetzte Stummschaltung erhält einen Ablaufzeitpunkt. Bereits vorher stummgeschaltete Konten bleiben unbefristet, weil die Anwendung keine fremden Entscheidungen adoptiert. Fällige Einträge werden bei geöffneter App oder nach der nächsten Anmeldung geprüft. Fehlgeschlagene Aufhebungen bleiben sichtbar und können erneut angestoßen werden.

Die lokale Ablaufübersicht erlaubt außerdem, eine Vormerkung zu entfernen, ohne die aktuelle Stummschaltung aufzuheben.

---

## ♿ Ansicht & Barrierefreiheit

Die Einstellungen sind bereits vor der Anmeldung erreichbar und bleiben lokal im Browser erhalten:

- **Ruhige Ansicht:** reduziert Dekoration, Leuchteffekte und visuelle Unruhe.
- **Hoher Kontrast:** verstärkt Text, Flächen, Rahmen und Fokusmarkierungen.
- **Bewegung reduzieren:** deaktiviert Animationen und weiche Übergänge; die Systemeinstellung `prefers-reduced-motion` wird beim ersten Besuch berücksichtigt.
- **Kompakte Kontolisten:** stellt lange Kartenverzeichnisse platzsparend als Zeilen dar.
- **Textgröße:** 100, 115 oder 130 Prozent.
- **Tastatur:** Tabs mit Pfeiltasten, `Pos1` und `Ende` bedienen; sichtbare Fokusmarkierungen und ein Sprunglink erleichtern die Navigation.
- **Semantik:** Tablist, Tabs, Panels, Statusbereiche, Kontolisten und Aktivitätsprotokoll besitzen passende ARIA-Rollen und Beziehungen.

---

## 🖥️ Desktop-App für Windows und Linux

### Installieren

Alle Pakete gibt es unter [Releases](https://github.com/kolkrabeofdoom/CTHULHU/releases).

**Windows:** `CTHULHU_x.y.z_x64-setup.exe` installiert ohne Administratorrechte für das eigene Benutzerkonto, die `.msi` eignet sich für verwaltete Umgebungen. Windows 10 und 11 bringen die benötigte WebView2-Laufzeit mit.

> ℹ️ Der Installer ist (noch) nicht signiert. Windows SmartScreen zeigt deshalb beim ersten Start einen Hinweis; über *Weitere Informationen → Trotzdem ausführen* geht es weiter. Wer dem nicht traut, baut die App selbst – das ist der Sinn von Open Source.

**Linux** (x86_64):

| Paket | Für | Installation |
|---|---|---|
| `CTHULHU_x.y.z_amd64.deb` | Debian, Ubuntu, Linux Mint | `sudo apt install ./CTHULHU_x.y.z_amd64.deb` |
| `CTHULHU-x.y.z-1.x86_64.rpm` | Fedora, openSUSE | `sudo dnf install ./CTHULHU-x.y.z-1.x86_64.rpm` |
| `CTHULHU_x.y.z_amd64.AppImage` | alle anderen, ohne Installation | `chmod +x CTHULHU_*.AppImage` und starten |

`.deb` und `.rpm` ziehen WebKitGTK als Abhängigkeit automatisch nach; das AppImage bringt alles mit. Gebaut wird auf Ubuntu 22.04, die Pakete laufen also auch auf etwas älteren Distributionen.

> ℹ️ Für *Angemeldet bleiben* braucht Linux einen Secret-Service-Tresor. GNOME und KDE bringen ihn mit (GNOME Schlüsselbund bzw. KWallet), unter schlanken Fenstermanagern hilft `gnome-keyring` oder KeePassXC mit aktivierter Secret-Service-Integration. Ohne Tresor funktioniert die App normal, man meldet sich nur bei jedem Start neu an.

### Was anders ist als im Browser

- **Angemeldet bleiben:** Optional wird die Sitzung (Server, DID, Handle, Refresh-Token) im Anmeldetresor des Systems abgelegt, nie das App-Passwort. Abmelden löscht den Eintrag und beendet die Sitzung auch beim Server. Von Hand entfernen lässt er sich unter Windows über *Windows-Anmeldeinformationen → de.kolkrabeofdoom.cthulhu*, unter Linux etwa in *Seahorse* (Passwörter und Schlüssel) oder im KWallet-Manager.
- **Eigener Datenspeicher:** Die App sieht die Daten der Browser-Version nicht. Zum Umziehen in der Browser-Version auf dem Anmeldebildschirm *Lokale Daten sichern & übernehmen → Sicherung speichern* wählen und die Datei in der App unter *Daten aus der Browser-Version übernehmen* einlesen.
- **Exporte** (JSON, CSV) landen im Download-Ordner; der Pfad erscheint im Protokoll.
- **Links** zu Bluesky-Profilen öffnen sich im Standardbrowser.
- Es läuft immer nur eine Instanz, damit sich Warteschlangen nicht gegenseitig stören.
- **Automatische Updates:** Kurz nach dem Start fragt die App bei GitHub nach einer neuen Version. Gibt es eine, erscheint oben ein Hinweis; erst nach einem Klick auf *Jetzt installieren* und einer Rückfrage wird sie geladen, installiert und die App neu gestartet. Installiert wird nur, was mit dem Projektschlüssel signiert ist. Updates erhalten der Windows-Installer (.exe) und das AppImage; bei .msi, .deb und .rpm bietet der Hinweis im Zweifel die Download-Seite an.

### Selbst bauen

Voraussetzungen: [Node.js](https://nodejs.org/) 20+ und [Rust](https://rustup.rs/), dazu

- **Windows:** die [Visual Studio Build Tools](https://visualstudio.microsoft.com/de/visual-cpp-build-tools/) mit „Desktopentwicklung mit C++“,
- **Linux (Debian/Ubuntu):** `sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev libdbus-1-dev build-essential file patchelf`.

```bash
npm install
npm run desktop:build     # Installer in src-tauri/target/release/bundle/
npm run desktop:dev       # App mit Hot Reload während der Entwicklung
```

Gebaut werden jeweils die Pakete des eigenen Systems. Bei jedem Tag `v*` baut GitHub Actions die Windows- und Linux-Pakete automatisch und legt einen Release-Entwurf an.

#### Updates veröffentlichen

Updates sind signiert. Der öffentliche Schlüssel steht in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), der private liegt nur als Repository-Secret bei GitHub:

1. Schlüssel einmalig erzeugen: `npx tauri signer generate -w ~/.tauri/cthulhu.key` (mit Passwort).
2. Inhalt von `~/.tauri/cthulhu.key.pub` als `pubkey` eintragen.
3. Unter *Settings → Secrets and variables → Actions* die Secrets `TAURI_SIGNING_PRIVATE_KEY` (Inhalt von `cthulhu.key`) und `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` anlegen.

Ab dann baut jeder Tag `v*` zusätzlich signierte Update-Pakete und eine `latest.json`. Sobald der Release-Entwurf veröffentlicht ist, sehen ihn installierte Apps als Update. Ohne Secret bauen PRs und Forks weiterhin die normalen Pakete. Der private Schlüssel darf nicht verloren gehen: Ohne ihn können installierte Apps keine Updates mehr annehmen.

---

## 🌍 Sprachen

Die Oberfläche gibt es auf **Deutsch**, **Englisch** und **Plattdüütsk (Ostwestfaolsk)**. Die Sprache lässt sich oben rechts wählen und bleibt im Browser gespeichert; ohne gespeicherte Wahl gilt Deutsch für deutschsprachige Browser, sonst Englisch. Ein Wechsel lädt die Seite neu.

> ℹ️ Übersetzt sind alle Texte der Oberfläche, Meldungen und Dialoge. Nur die Beispieldaten des Demo-Modus (Namen, Beiträge, Profiltexte) bleiben unübersetzt.

So funktioniert es technisch: Übersetzbare Elemente in `index.html` tragen `data-i18n="schlüssel"` beziehungsweise `data-i18n-attr="placeholder:schlüssel"`. Die Wörterbücher liegen in `src/i18n/` (`de.js`, `en.js`, `nds.js`); im Code steht `t('schlüssel', { werte })`. Fehlt ein Text auf Platt, erscheint der hochdeutsche. Tests stellen sicher, dass alle Sprachen dieselben Schlüssel und Platzhalter haben und der deutsche Text mit dem HTML übereinstimmt.

---

## 🚀 Erste Schritte (Browser-Version)

### Voraussetzungen

- [Node.js](https://nodejs.org/) 20 oder neuer
- Ein [Bluesky](https://bsky.app)-Konto
- Ein eigenes **App-Passwort** für C.T.H.U.L.H.U.

> ⚠️ **Verwende nicht dein Hauptpasswort.** Erstelle in Bluesky unter *Einstellungen → Privatsphäre & Sicherheit → App-Passwörter* ein separates App-Passwort.

### Installation

```bash
git clone https://github.com/kolkrabeofdoom/CTHULHU.git
cd CTHULHU
npm install
```

`npm install` lädt die Build-Werkzeuge (Vite, ESLint, Tauri-CLI) und die Schriften.

### Server starten

```bash
npm run build
npm start
```

Unter Windows erledigt `run.bat` alle Schritte auf einmal. Öffne danach [http://localhost:3000](http://localhost:3000).

Die Serveradresse im Login kann für eine eigene PDS-Instanz angepasst werden. Profile lassen sich lokal für den schnelleren Kontowechsel vormerken. Gespeichert werden nur Handle, Server, Anzeigename und Avatar, nie das Passwort. Ältere Versionen haben das App-Passwort mitgespeichert; diese Einträge werden beim ersten Start automatisch bereinigt.

Der Server lauscht nur auf `127.0.0.1`. Wer ihn bewusst im Netzwerk anbieten will, setzt `CTHULHU_HOST=0.0.0.0` und weiß hoffentlich, was er tut.

### Demo- & Testmodus

```text
http://localhost:3000/?test=1
```

Der Testmodus lädt Demo-Daten für alle neun Module und sendet keine Kontoänderungen. Im **Fehlerlabor** kann für die nächste simulierte Massenaktion eines dieser Szenarien aktiviert werden:

- Verbindungsabbruch nach einem erfolgreich bearbeiteten Konto,
- abgelaufene Sitzung vor dem ersten Konto,
- Ratenlimit vor dem ersten Konto,
- Server-Zeitüberschreitung vor dem ersten Konto.

Jedes Szenario wird einmal ausgelöst und danach deaktiviert. So lässt sich die pausierte Queue direkt mit **Abgleichen & fortsetzen** prüfen, ohne dass das Labor zur Dauerinstallation des Untergangs wird.

---

## 🔐 Privatsphäre & Sicherheit

- Die Anwendung wird lokal bereitgestellt und enthält keine Tracker, Analytics oder Telemetrie.
- Das App-Passwort wird nur für die Anmeldung verwendet und danach aus dem Formular entfernt. Sitzungstoken liegen ausschließlich im Arbeitsspeicher des Tabs; ein Neuladen meldet ab.
- Abgelaufene Access-Tokens werden automatisch über den Refresh-Token erneuert. Beim Abmelden wird die Sitzung auch serverseitig beendet.
- Der Access-Token wird ausschließlich an den Server gesendet, an dem die Anmeldung erfolgte.
- Fremde Inhalte (Anzeigenamen, Profiltexte, Antworten) werden grundsätzlich escaped. Eine Content-Security-Policy erlaubt nur eigene Skripte; Inline-Skripte und Inline-Eventhandler sind gesperrt.
- Der lokale Server liefert nur den Build-Ordner `dist/` aus, lauscht nur auf localhost und lehnt fremde Host-Header ab.
- Die Desktop-App darf nur drei eigene Befehle aufrufen (Sitzung lesen, speichern, löschen) und Links ausschließlich per `https://` im Standardbrowser öffnen. Dateisystem, Shell und andere Systemfunktionen sind nicht freigegeben.
- API-Anfragen gehen direkt an den gewählten PDS beziehungsweise die von Bluesky verwendeten XRPC-Dienste.
- Der optionale URL-Import ruft ausschließlich die von der nutzenden Person angegebene Adresse ab.
- Whitelist, Bewertungen, Ablaufzeiten und Ansichtseinstellungen liegen im `localStorage` beziehungsweise `sessionStorage` des Browsers.
- Große Daten, die mit der Kontogröße wachsen (Schutzcenter-Aufträge, Verlauf, Listen-Snapshots), liegen in **IndexedDB**. Der `localStorage` fasst nur rund 5 Millionen Zeichen und reicht bei großen Konten nicht. Ältere Einträge ziehen beim ersten Start automatisch um; die Sicherung umfasst beide Speicher.
- Kontobezogene Daten werden nach DID und PDS-Server getrennt gespeichert.
- Exporte werden lokal im Browser erzeugt.
- Schutzdaten werden vor Konto-Massenaktionen vollständig geladen; bei unvollständigen Daten oder unsicherem Zustand pausiert die Queue.

---

## 🧪 Tests & Qualitätssicherung

```bash
npm test
```

Die derzeit **111 JavaScript- und 4 Rust-Tests** prüfen unter anderem:

- Schutzregeln und kombinierte Aktionen,
- Deduplizierung und vollständige Pagination samt Seitenlimit und Schutz vor endlos wiederholten Seiten,
- Wiederaufnahme nach verlorenen Serverantworten,
- sichere Soft-Block-Phasen und bestehende Blocks,
- Speicherfehler vor Kontoänderungen,
- Simulation ohne API-Aufrufe,
- Ratenlimits: Abwarten, Vorab-Bremse, Tageslimit und Abbruch,
- Übersetzungen: gleiche Schlüssel und Platzhalter in allen Sprachen, HTML und Wörterbuch im Einklang,
- gebündelte Schreibzugriffe: Bündelgröße, Kosten, Schutz, Teilabbruch und Wiederaufnahme ohne Duplikate,
- erklärbare Audit-Schwellen und unbekannte Daten,
- Snapshots und Änderungen abonnierter Moderationslisten,
- zeitlich begrenzte Stummschaltungen,
- Tastaturnavigation und Ansichtseinstellungen,
- einmalige Fehlerszenarien im Testlabor,
- Escaping fremder Profildaten und das Verbot ungeschützter `innerHTML`-Zuweisungen,
- Token-Erneuerung und Token-Versand nur an den eigenen PDS,
- den lokalen Server gegen Pfad-Ausbrüche, versteckte Dateien und fremde Host-Header,
- Sicherung und Übernahme lokaler Daten einschließlich Rückabwicklung bei vollem Speicher,
- die Übereinstimmung der CSP zwischen Browser- und Desktop-Version sowie die Minimalrechte der App,
- die Prüfung der Sitzungsdaten für den Tresor des Betriebssystems (`cargo test` in `src-tauri`).

Zusätzlich prüft `npm run check:dom`, ob alle von JavaScript angesprochenen DOM-IDs existieren, und `npm run lint` meldet unter anderem jede nicht definierte Variable. `npm run check` fasst alles samt Build zusammen.

### Oberflächentests

```bash
npm run test:ui
```

19 Klicktests mit [Playwright](https://playwright.dev) bedienen die App im Demo-Modus (`?test`) wie ein Mensch, ohne echten Bluesky-Account:

- Start, alle Arbeitsbereiche, Sprachwechsel und Ansichtseinstellungen samt Neuladen,
- Block-Entferner: Phantom-Blocks auswählen, Schutz geschützter Konten, Vorschau im Schutzcenter und Ausführen, Simulationsmodus,
- Blocker, Follower-Abgleich, Überlappungs-Finder, Geister-Auditor, Interaktions-Auditor, Timeline-Filter, Listen-Manager und Whitelist,
- Abmelden: Kein Arbeitsbereich behält Daten des vorigen Kontos,
- Speicher: Alte Aufträge ziehen nach IndexedDB um, neue landen dort, und Daten jenseits der `localStorage`-Grenze lassen sich speichern.

Jeder Test schlägt außerdem fehl, sobald im Browser ein Fehler in der Konsole oder eine unbehandelte Ausnahme auftritt. Lokal nutzt Playwright das installierte Edge (Windows) oder Chrome, ein eigener Browser-Download ist nicht nötig. Auf GitHub laufen die Tests als eigener Job; bei Fehlern liegen dort Spuren (`test-results/`) zum Nachvollziehen bereit.

---

## 🛠️ Technische Architektur

```text
C.T.H.U.L.H.U./
├── index.html                  # Oberfläche mit neun Arbeitsbereichen
├── src/
│   ├── app/
│   │   ├── main.js             # Einstiegspunkt, Ladereihenfolge
│   │   ├── tabs.js             # Tab-Navigation
│   │   ├── demo.js             # Demo-Daten für ?test=1
│   │   └── desktop.js          # Anpassungen für die Desktop-App
│   ├── i18n/                   # Wörterbücher: de, en, nds (Plattdüütsk)
│   ├── shared/                 # gemeinsame Infrastruktur ohne Abhängigkeit zu Modulen
│   │   ├── state.js, dom.js    # gemeinsamer Zustand (Sitzung, eigene Kontakte) und DOM-Referenzen
│   │   ├── store.js            # Zustand je Bereich: defineStore, Zurücksetzen beim Abmelden
│   │   ├── kv-store.js         # große lokale Daten in IndexedDB, Umzug aus dem localStorage
│   │   ├── api.js              # apiFetch und Sitzungs-Client
│   │   ├── session-core.js     # Token-Erneuerung, Token nur an den eigenen PDS
│   │   ├── html.js             # html`...`-Template mit automatischem Escaping
│   │   ├── platform.js         # Browser oder Desktop: Tresor, Links, Downloads
│   │   ├── contacts.js, profiles.js, identity.js, whitelist-store.js, log.js
│   │   └── avatar-fallback.js
│   ├── features/               # ein Ordner je Modul, eigener Zustand in *-state.js
│   │   ├── auth/               # Anmeldung, gespeicherte Profile
│   │   ├── blocklist/          # Block-Entferner, Diagramm, Listenwerkzeuge
│   │   ├── blocker/  followers/  overlap/  interactions/  timeline/
│   │   ├── ghosts/             # Auditor plus reine Auswertung (ghost-analysis.js)
│   │   ├── lists/              # Listen-Manager plus Abo-Monitor
│   │   ├── history/  whitelist/
│   │   ├── safety/             # Schutzcenter, Vorschau, wiederaufnehmbare Warteschlange
│   │   ├── backup/             # Sicherung und Übernahme lokaler Daten
│   │   ├── timed-mute/  a11y/  test-lab/
│   └── styles/                 # style.css plus components.css (Hilfsklassen)
├── src-tauri/                  # Desktop-App (Tauri 2): Fenster, Sitzungstresor, Rechte, Icons
├── public/                     # unveränderte statische Dateien (Logo)
├── tests/                      # Node-Test-Suite
├── scripts/check-dom-ids.js    # prüft alle getElementById-Aufrufe gegen das HTML
├── server.js                   # lokaler Server für den Build in dist/
├── csp.config.js               # Content-Security-Policy für Browser und App
├── vite.config.js, eslint.config.js
├── .github/workflows/          # Prüfung, Windows- und Linux-Pakete per GitHub Actions
└── run.bat                     # Windows-Start: installieren, bauen, starten
```

Jedes Modul ist ein ES-Modul mit expliziten Imports. Die rein logischen Kerne (`*-core.js`, `ghost-analysis.js`, `session-core.js`, `html.js`) kommen ohne DOM aus und werden direkt in Node getestet. Vite bündelt alles samt Schriften in `dist/`. Zur Laufzeit wird nichts von Dritten nachgeladen, auch keine Google Fonts mehr; die einzige gebündelte Bibliothek ist die Tauri-Schnittstelle, die im Browser untätig bleibt.

### Entwicklung

```bash
npm install        # einmalig: Vite, ESLint, Schriften
npm run dev        # Entwicklungsserver mit Hot Reload auf http://127.0.0.1:5173
npm run check      # ESLint, DOM-ID-Prüfung, Tests und Build in einem Rutsch
npm run test:ui    # Oberflächentests im Demo-Modus (Playwright)
```

## 🤝 Mitwirken

Beiträge, Fehlerberichte, Forschungshinweise und Feature-Ideen sind willkommen. Bitte erstelle ein [Issue](https://github.com/kolkrabeofdoom/CTHULHU/issues) oder reiche einen Pull Request ein. Ein solidarischer Umgang miteinander ist dabei Teil der technischen Qualität, kein optionales Theme.

---

## 📜 Lizenz

[MIT](LICENSE) — freie Nutzung, Modifikation und Weitergabe.

---

## 🐦 Mit 🖤 entwickelt für die Bluesky-Community

*Von [Kolkrabe of Doom](https://bsky.app/profile/kolkrabe.bsky.social) — „Just your average postanarchist nerd raven“*
