// Platzhalter für Avatare, die nicht laden (CSP-tauglich, ohne Inline-Handler).

// Avatare, die nicht laden, durch den Platzhalter ersetzen (ersetzt frühere Inline-onerror-Handler, CSP-tauglich)
document.addEventListener('error', (event) => {
    const img = event.target;
    if (img && img.tagName === 'IMG' && img.dataset.fallback === 'avatar') {
        delete img.dataset.fallback;
        img.removeAttribute('src');
        img.className = 'avatar-placeholder';
    }
}, true);