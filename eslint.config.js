// ESLint flat config, run by `make lint`. The recommended rule sets of ESLint, typescript-eslint and eslint-plugin-vue,
// then eslint-config-prettier last, which turns off every rule Prettier already owns, so the two never disagree.
// Turn a rule off only with a comment saying why it is wrong for loom, never because the current code breaks it.
import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
    {
        ignores: ['dist/', 'coverage/', 'bin/', 'node_modules/', 'dev-dist/']
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    ...vue.configs['flat/recommended'],
    {
        files: ['**/*.vue'],
        languageOptions: {
            parserOptions: { parser: tseslint.parser }
        }
    },
    {
        files: ['src/**'],
        languageOptions: { globals: globals.browser }
    },
    {
        files: ['*.ts', '*.js', 'scripts/**'],
        languageOptions: { globals: globals.node }
    },
    {
        // A spec defines small stub components next to the test that mounts them; moving each into a file of its
        // own would scatter one test's fixture over several files.
        files: ['**/*.spec.ts', 'src/**/__tests__/**'],
        rules: { 'vue/one-component-per-file': 'off' }
    },
    prettier
)
