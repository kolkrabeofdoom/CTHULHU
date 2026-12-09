import js from '@eslint/js';
import globals from 'globals';

export default [
    { ignores: ['dist/**', 'src-tauri/target/**', 'node_modules/**', 'test-results/**', 'playwright-report/**'] },
    js.configs.recommended,
    {
        files: ['src/**/*.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser },
        rules: {
            'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
            'no-empty': ['error', { allowEmptyCatch: true }]
        }
    },
    {
        files: ['tests/**/*.js', 'scripts/**/*.js', 'server.js', 'vite.config.js', 'eslint.config.js', 'csp.config.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
        rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }] }
    },
    {
        // Oberflächentests laufen in Node, Teile davon (addInitScript) im Browser.
        files: ['e2e/**/*.js', 'playwright.config.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
        rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }] }
    }
];
