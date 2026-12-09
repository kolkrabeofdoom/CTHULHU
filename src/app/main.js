// Einstiegspunkt von C.T.H.U.L.H.U.
//
// Die Reihenfolge der Imports entspricht der früheren <script>-Reihenfolge:
// erst Grundfunktionen und Module, dann die Erweiterungen (Schutzcenter,
// Geister-Auditor, Ablaufzeiten, Listenmonitor, Barrierefreiheit, Testlabor),
// die beim Laden eigene Bedienelemente in die Oberfläche einhängen.

import '@fontsource/space-grotesk/latin-400.css';
import '@fontsource/space-grotesk/latin-ext-400.css';
import '@fontsource/space-grotesk/latin-500.css';
import '@fontsource/space-grotesk/latin-ext-500.css';
import '@fontsource/space-grotesk/latin-600.css';
import '@fontsource/space-grotesk/latin-ext-600.css';
import '@fontsource/space-grotesk/latin-700.css';
import '@fontsource/space-grotesk/latin-ext-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-ext-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-ext-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-ext-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-sans/latin-ext-700.css';
import '@fontsource/space-mono/latin-400.css';
import '@fontsource/space-mono/latin-ext-400.css';
import '@fontsource/space-mono/latin-700.css';
import '@fontsource/space-mono/latin-ext-700.css';

// components.css zuerst: gleich spezifische !important-Regeln der übrigen Dateien
// sollen wie früher gegenüber den ehemaligen Inline-Styles gewinnen.
import '../styles/components.css';
import '../styles/style.css';
import '../styles/safety.css';
import '../styles/list-monitor.css';
import '../styles/a11y.css';
import '../styles/test-lab.css';
import '../styles/i18n.css';

// Zuerst die Sprache: übersetzt die Oberfläche, bevor die Module sie verändern.
import './i18n-boot.js';

import '../shared/avatar-fallback.js';
import '../features/auth/login.js';
import '../features/blocklist/blocklist.js';
import '../features/blocklist/chart.js';
import '../features/blocklist/mute-list-tools.js';

import { loadSavedProfiles } from '../features/auth/saved-profiles.js';
import { initBlockerTab } from '../features/blocker/blocker.js';
import { initFollowerCopier } from '../features/followers/followers.js';
import { loadActionHistory } from '../features/history/history.js';
import { initTimelineTab } from '../features/timeline/timeline.js';
import { initWhitelistTab } from '../features/whitelist/whitelist.js';
import { startDemoMode } from './demo.js';
import { initDesktop } from './desktop.js';
import { resumeStoredSession } from '../features/auth/login.js';
import { initBackupPanel } from '../features/backup/backup-ui.js';

import '../features/ghosts/ghost-ui.js';
import '../features/safety/safety-ui.js';
import '../features/timed-mute/timed-mute-ui.js';
import '../features/lists/list-monitor-ui.js';
import '../features/a11y/a11y-ui.js';
import '../features/test-lab/test-lab.js';

initDesktop();
initBackupPanel();
loadSavedProfiles();
initFollowerCopier();
initWhitelistTab();
initTimelineTab();
initBlockerTab();
loadActionHistory();

if (new URLSearchParams(window.location.search).has('test')) {
    startDemoMode();
} else {
    resumeStoredSession();
}
