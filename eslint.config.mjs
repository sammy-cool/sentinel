import next from 'eslint-config-next/core-web-vitals';
import sonar from 'eslint-plugin-sonarjs';
const config = [
  ...next,
  sonar.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      'sonarjs/no-nested-conditional': 'off',
      'sonarjs/cognitive-complexity': ['warn', 15],
      'sonarjs/pseudo-random': 'error',
      'sonarjs/no-ignored-exceptions': 'off',
      'sonarjs/no-unused-vars': 'off',
      'sonarjs/no-dead-store': 'off',
      'sonarjs/unused-import': 'off',
      'sonarjs/super-linear-regex': 'error',
      'sonarjs/duplicates-in-character-class': 'error',
      'sonarjs/no-identical-conditions': 'error',
      'sonarjs/no-identical-expressions': 'error',
      'sonarjs/no-all-duplicated-branches': 'error',
      'sonarjs/no-element-overwrite': 'error',
      'sonarjs/no-use-of-empty-return-value': 'error',
    },
  },
];
export default config;
