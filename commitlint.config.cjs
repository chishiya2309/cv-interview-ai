module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'refactor', 'test', 'chore', 'style', 'perf'],
    ],
    'scope-enum': [
      2,
      'always',
      ['fe', 'be', 'ai', 'db', 'shared', 'docs', 'ci', 'root'],
    ],
    'subject-max-length': [2, 'always', 72],
  },
};