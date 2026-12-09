// Interaktions-Auditor: einfache Spam-Erkennung für Kommentare. Ohne DOM, damit in Node testbar.

// Wortgrenzen, damit "learn" nicht als "earn" und "investigation" nicht als "invest" zählt.
const SPAM_WORDS = /\b(whatsapp|telegram|dm me|money|crypto|invest|earn)\b/i;
// Telefonnummer-ähnlich (+ und mindestens sieben Ziffern/Trenner), nicht ein bloßes "+1".
const PHONE_LIKE = /\+\d[\d\s().-]{5,}\d/;

/** true, wenn der Kommentartext typische Spam-Merkmale enthält. */
export function isSpamText(text) {
    const value = String(text || '');
    return SPAM_WORDS.test(value) || PHONE_LIKE.test(value);
}
