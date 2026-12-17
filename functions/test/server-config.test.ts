import { expect, it } from 'vitest';
import { loadServerEnvironment, parseEnvironment, serverHost } from '../src/server.js';

it('ignores blank lines and comments and preserves everything after the first equals sign', () => {
  const env: NodeJS.ProcessEnv = {};
  parseEnvironment([
    '# ignored', '', '   ', '  # also ignored', 'A=one=two==', 'EMPTY=',
    'JSON={"key":"$A"}', 'TEXT=  literal # text  ', 'QUOTED="as is"', 'COMMAND=$(echo hello)',
  ].join('\r\n'), env);
  expect(env).toEqual({
    A: 'one=two==', EMPTY: '', JSON: '{"key":"$A"}', TEXT: '  literal # text  ',
    QUOTED: '"as is"', COMMAND: '$(echo hello)',
  });
});

it('keeps existing values, including empty values, and the first occurrence in the file', () => {
  const env = { HOST: '127.0.0.1', EMPTY: '' };
  parseEnvironment('HOST=0.0.0.0\nEMPTY=replace\nNEW=first\nNEW=second', env);
  expect(env).toEqual({ HOST: '127.0.0.1', EMPTY: '', NEW: 'first' });
});

it.each(['missing-assignment', '=value', 'BAD NAME=value', '1BAD=value', 'export KEY=value'])(
  'rejects malformed assignments without echoing file contents (%s)', line => {
    expect(() => parseEnvironment('# header\n' + line, {})).toThrow(/^Invalid ENV_FILE at line 2$/);
  },
);

it('reports an unreadable file without exposing its path', () => {
  expect(() => loadServerEnvironment({ ENV_FILE: import.meta.filename + '/missing' }))
    .toThrow(/^Cannot read ENV_FILE$/);
  expect(() => loadServerEnvironment({})).not.toThrow();
});

it('defaults to loopback and accepts the container bind address', () => {
  expect(serverHost(undefined)).toBe('127.0.0.1');
  expect(serverHost('0.0.0.0')).toBe('0.0.0.0');
});

it.each(['', '  ', '\t'])('rejects a blank HOST', host => {
  expect(() => serverHost(host)).toThrow(/^Invalid HOST$/);
});
