'use strict';
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.A11yCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const VERSION = 1;
    const TEXT_SCALES = [100, 115, 130];
    const DEFAULTS = Object.freeze({
        version: VERSION,
        calm: false,
        highContrast: false,
        reduceMotion: false,
        compact: false,
        textScale: 100
    });

    function normalize(value, systemReducedMotion = false) {
        const input = value && typeof value === 'object' ? value : {};
        return {
            version: VERSION,
            calm: input.calm === true,
            highContrast: input.highContrast === true,
            reduceMotion: typeof input.reduceMotion === 'boolean' ? input.reduceMotion : !!systemReducedMotion,
            compact: input.compact === true,
            textScale: TEXT_SCALES.includes(Number(input.textScale)) ? Number(input.textScale) : DEFAULTS.textScale
        };
    }

    function nextTabIndex(length, current, key) {
        if (!Number.isInteger(length) || length < 1) return -1;
        const index = Number.isInteger(current) && current >= 0 && current < length ? current : 0;
        if (key === 'Home') return 0;
        if (key === 'End') return length - 1;
        if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % length;
        if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + length) % length;
        return index;
    }

    return { VERSION, DEFAULTS, TEXT_SCALES, normalize, nextTabIndex };
});
