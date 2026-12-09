<div align="center">

<img src="screenshots/logo.jpg" alt="C.T.H.U.L.H.U. Logo" width="160" style="border-radius: 50%;" />
<p>...</p>
<img src="screenshots/CthulhuforBluesky.png" alt="C.T.H.U.L.H.U. Funktionsübersicht" width="500" style="border-radius: 50%;" />

# C.T.H.U.L.H.U.

### **C**leanup **T**ool for **H**eavy **U**nblocks, **L**ist **H**andling & **U**ser-**S**ifting

*Eine lokale, browserbasierte Suite zur selbstbestimmten Verwaltung von Bluesky-Konten*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-2.3.1-brightgreen.svg)](https://github.com/kolkrabeofdoom/CTHULHU/releases)
[![Platform](https://img.shields.io/badge/platform-Bluesky%20%2F%20AT%20Protocol-0085ff.svg)](https://bsky.app)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/tests-51%20passing-10b981.svg)](#-tests--qualitätssicherung)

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

Die gemeinsame Queue gilt für Blockieren, Block-Import, Entblocken, Folgen, Entfolgen, Soft-Block, Stummschalten, Aufheben einer Stummschaltung und die Umwandlung von Blocks in Mutes. Sie arbeitet Konten bewusst nacheinander ab. Das ist langsamer als ungezügelte Parallelität, lässt sich aber sicher speichern, prüfen und wiederaufnehmen.

Jeder Eintrag speichert eine eigene technische Kennung. Bereits vorhandene Records werden nicht doppelt erstellt; bereits entfernte Records werden nicht erneut gelöscht. Nach einer verlorenen Serverantwort prüft die Wiederaufnahme den tatsächlichen Repository-Stand. Pro Konto verhindert die Web-Locks-API konkurrierende Queues in mehreren Tabs.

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

## 🚀 Erste Schritte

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

`npm install` lädt nur Build-Werkzeuge (Vite, ESLint) und die Schriften. Zur Laufzeit hat C.T.H.U.L.H.U. keine Abhängigkeiten.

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
- Der lokale Server liefert nur die Dateien aus, die `index.html` einbindet, lauscht nur auf localhost und lehnt fremde Host-Header ab.
- API-Anfragen gehen direkt an den gewählten PDS beziehungsweise die von Bluesky verwendeten XRPC-Dienste.
- Der optionale URL-Import ruft ausschließlich die von der nutzenden Person angegebene Adresse ab.
- Whitelist, Bewertungen, Warteschlange, Listen-Snapshots, Ablaufzeiten, Ansichtseinstellungen und Verlauf liegen im `localStorage` beziehungsweise `sessionStorage` des Browsers.
- Kontobezogene Daten werden nach DID und PDS-Server getrennt gespeichert.
- Exporte werden lokal im Browser erzeugt.
- Schutzdaten werden vor Konto-Massenaktionen vollständig geladen; bei unvollständigen Daten oder unsicherem Zustand pausiert die Queue.

---

## 🧪 Tests & Qualitätssicherung

```bash
npm test
```

Die derzeit **51 Tests** prüfen unter anderem:

- Schutzregeln und kombinierte Aktionen,
- Deduplizierung und vollständige Pagination,
- Wiederaufnahme nach verlorenen Serverantworten,
- sichere Soft-Block-Phasen und bestehende Blocks,
- Speicherfehler vor Kontoänderungen,
- Simulation ohne API-Aufrufe,
- erklärbare Audit-Schwellen und unbekannte Daten,
- Snapshots und Änderungen abonnierter Moderationslisten,
- zeitlich begrenzte Stummschaltungen,
- Tastaturnavigation und Ansichtseinstellungen,
- einmalige Fehlerszenarien im Testlabor,
- Escaping fremder Profildaten und das Verbot ungeschützter `innerHTML`-Zuweisungen,
- Token-Erneuerung und Token-Versand nur an den eigenen PDS,
- den lokalen Server gegen Pfad-Ausbrüche, versteckte Dateien und fremde Host-Header.

Zusätzlich prüft `npm run check:dom`, ob alle von JavaScript angesprochenen DOM-IDs existieren, und `npm run lint` meldet unter anderem jede nicht definierte Variable. `npm run check` fasst alles samt Build zusammen.

---

## 🛠️ Technische Architektur

```text
C.T.H.U.L.H.U./
├── index.html                  # Oberfläche mit neun Arbeitsbereichen und Content-Security-Policy
├── src/
│   ├── app/
│   │   ├── main.js             # Einstiegspunkt, Ladereihenfolge
│   │   ├── tabs.js             # Tab-Navigation
│   │   └── demo.js             # Demo-Daten für ?test=1
│   ├── shared/                 # gemeinsame Infrastruktur ohne Abhängigkeit zu Modulen
│   │   ├── state.js, dom.js    # Zustand und DOM-Referenzen
│   │   ├── api.js              # apiFetch und Sitzungs-Client
│   │   ├── session-core.js     # Token-Erneuerung, Token nur an den eigenen PDS
│   │   ├── html.js             # html`...`-Template mit automatischem Escaping
│   │   ├── contacts.js, profiles.js, identity.js, whitelist-store.js, log.js
│   │   └── avatar-fallback.js
│   ├── features/               # ein Ordner je Modul
│   │   ├── auth/               # Anmeldung, gespeicherte Profile
│   │   ├── blocklist/          # Block-Entferner, Diagramm, Listenwerkzeuge
│   │   ├── blocker/  followers/  overlap/  interactions/  timeline/
│   │   ├── ghosts/             # Auditor plus reine Auswertung (ghost-analysis.js)
│   │   ├── lists/              # Listen-Manager plus Abo-Monitor
│   │   ├── history/  whitelist/
│   │   ├── safety/             # Schutzcenter, Vorschau, wiederaufnehmbare Warteschlange
│   │   ├── timed-mute/  a11y/  test-lab/
│   └── styles/                 # style.css plus components.css (Hilfsklassen)
├── public/                     # unveränderte statische Dateien (Logo)
├── tests/                      # Node-Test-Suite
├── scripts/check-dom-ids.js    # prüft alle getElementById-Aufrufe gegen das HTML
├── server.js                   # lokaler Server für den Build in dist/
├── vite.config.js, eslint.config.js
└── run.bat                     # Windows-Start: installieren, bauen, starten
```

Jedes Modul ist ein ES-Modul mit expliziten Imports. Die rein logischen Kerne (`*-core.js`, `ghost-analysis.js`, `session-core.js`, `html.js`) kommen ohne DOM aus und werden direkt in Node getestet. Vite bündelt alles samt Schriften in `dist/`. Zur Laufzeit gibt es keine Abhängigkeiten und keine Verbindungen zu Dritten, also auch kein Google-Fonts-Abruf mehr.

### Entwicklung

```bash
npm install        # einmalig: Vite, ESLint, Schriften
npm run dev        # Entwicklungsserver mit Hot Reload auf http://127.0.0.1:5173
npm run check      # ESLint, DOM-ID-Prüfung, Tests und Build in einem Rutsch
```

## 🤝 Mitwirken

Beiträge, Fehlerberichte, Forschungshinweise und Feature-Ideen sind willkommen. Bitte erstelle ein [Issue](https://github.com/kolkrabeofdoom/CTHULHU/issues) oder reiche einen Pull Request ein. Ein solidarischer Umgang miteinander ist dabei Teil der technischen Qualität, kein optionales Theme.

---

## 📜 Lizenz

[MIT](LICENSE) — freie Nutzung, Modifikation und Weitergabe.

---

## 🐦 Mit 🖤 entwickelt für die Bluesky-Community

*Von [Kolkrabe of Doom](https://bsky.app/profile/kolkrabe.bsky.social) — „Just your average postanarchist nerd raven“*
