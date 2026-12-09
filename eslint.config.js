import js from '@eslint/js';
import globals from 'globals';

export default [
    { ignores: ['dist/**', 'src-tauri/target/**', 'node_modules/**'] },
    js.configs.recommended,
    {
        files: ['src/**/*.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.browser },
        rules: {
            'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
            'no-empty': ['error', { allowEmptyCatch: true }]
        }
    },
    {
        files: ['tests/**/*.js', 'scripts/**/*.js', 'server.js', 'vite.config.js', 'eslint.config.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
        rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }] }
    }
];
