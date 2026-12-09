// Aktivitätsprotokoll im Terminal-Bereich.
import { DOM } from './dom.js';

// --- UTILITIES ---

// Log message to virtual terminal
export function log(message, type = 'info') {
    const time = new Date().toLocaleTimeString();
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;
    entry.textContent = `[${time}] ${message}`;
    DOM.logTerminal.appendChild(entry);
    DOM.logTerminal.scrollTop = DOM.logTerminal.scrollHeight;
}