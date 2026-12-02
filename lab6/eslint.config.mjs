import stylistic from '@stylistic/eslint-plugin'

const arrowFunction = {
  selector: 'VariableDeclaration:has(> VariableDeclarator > ArrowFunctionExpression)',
}

export default [
  {
    ignores: ['**/.next/**', '**/node_modules/**'],
    files: ['**/*.{js,jsx,mjs,cjs}'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      '@stylistic': stylistic,
    },
    rules: {
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: '*', next: 'function' },
        { blankLine: 'always', prev: 'function', next: '*' },
        { blankLine: 'always', prev: '*', next: arrowFunction },
        { blankLine: 'always', prev: arrowFunction, next: '*' },
        { blankLine: 'always', prev: '*', next: 'export' },
        { blankLine: 'always', prev: '*', next: 'return' },
        { blankLine: 'always', prev: 'block-like', next: ['const', 'let', 'var', 'try', 'if'] },
        { blankLine: 'always', prev: 'block-like', next: { selector: 'ExpressionStatement[expression.type="AwaitExpression"]' } },
        {
            blankLine: 'always',
            prev: { selector: 'ExportNamedDeclaration:has(> ClassDeclaration)' },
            next: ['const', 'let', 'var'],
        },
        {
          blankLine: 'always',
          prev: {
            selector: 'IfStatement[consequent.type!="BlockStatement"]',
          },
          next: '*',
        },
        {
          blankLine: 'always',
          prev: {
            selector:
              'VariableDeclaration:has(> VariableDeclarator > ' +
              ':matches(ObjectExpression, ClassExpression, FunctionExpression, ArrowFunctionExpression))',
            lineMode: 'multiline',
          },
          next: '*',
        },
        {
          blankLine: 'always',
          prev: {
            selector:
              'ExpressionStatement[expression.type="CallExpression"], ' +
              'ExpressionStatement[expression.type="AwaitExpression"][expression.argument.type="CallExpression"]',
            lineMode: 'multiline',
          },
          next: '*',
        },
        {
          blankLine: 'always',
          prev: ['multiline-const', 'multiline-let', 'multiline-var'],
          next: '*',
        },
      ],
    },
  },
]