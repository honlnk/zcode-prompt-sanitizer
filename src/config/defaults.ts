import type { RewriteRule, SanitizerConfig } from '../types.js';

/**
 * Built-in default ruleset. These cover the specific ZCode injections that
 * trigger third-party WAF false positives observed in the wild — most notably
 * the git status hint `Main branch (you will usually use this for PRs): master`
 * which Tencent Copilot's WAF flags as a prompt-injection pattern.
 *
 * Rules are deliberately conservative: literal substring matches, no regex.
 * The git-hint rules cover `system`, `assistant` and `user`:
 *  - `system`: the injection site in older ZCode versions.
 *  - `assistant`: Tencent's channel gate scans assistant history too. Once a
 *    model reply quotes the trigger phrase, every following request in that
 *    session is rejected (HTTP 400 / code 11128, "Illegal API invocation from
 *    an unapproved channel") unless the echoed phrase is rewritten before
 *    forwarding. Reasoning text (`reasoning_content`) is scanned as well.
 *  - `user`: ZCode 4.x delivers the git-status system-reminder as a user
 *    message.
 * `tool` results are intentionally left untouched — they are file contents
 * the model asked to read and the gate does not scan them.
 */
const gitHintScopes = (): RewriteRule['scopes'] => ['system', 'assistant', 'user'];

export const BUILTIN_RULES: RewriteRule[] = [
  {
    id: 'zcode-git-pr-hint',
    description:
      "Neutralize ZCode's injected 'Main branch ... use this for PRs' git hint that Tencent WAF flags as prompt injection.",
    enabled: true,
    scopes: gitHintScopes(),
    // Match the whole injected sentence; replacement keeps the branch name
    // visible so the model still knows the default branch.
    match: 'Main branch (you will usually use this for PRs):',
    replacement: 'Default git branch:',
  },
  {
    id: 'zcode-git-pr-hint-lowercase',
    description: 'Same hint, lowercase variant used by some ZCode versions.',
    enabled: true,
    scopes: gitHintScopes(),
    match: 'main branch (you will usually use this for PRs):',
    replacement: 'Default git branch:',
  },
  {
    id: 'zcode-git-pr-hint-phrase',
    description:
      "Neutralize the bare 'you will usually use this for PRs' phrase (e.g. an assistant reply quoting the git hint) before it poisons later turns with upstream error 11128.",
    enabled: true,
    scopes: gitHintScopes(),
    match: 'you will usually use this for PRs',
    replacement: 'this is usually used for PRs',
  },
  {
    id: 'zcode-git-pr-hint-phrase-capitalized',
    description: 'Sentence-initial variant of the bare trigger phrase.',
    enabled: true,
    scopes: gitHintScopes(),
    match: 'You will usually use this for PRs',
    replacement: 'This is usually used for PRs',
  },
];

export function createDefaultConfig(): SanitizerConfig {
  return {
    port: 18790,
    host: '127.0.0.1',
    dashboard: {
      enabled: true,
      port: 0,
    },
    rules: structuredClone(BUILTIN_RULES),
    upstreams: {},
    maxBodyBytes: 8 * 1024 * 1024,
    verbose: false,
    requestFixes: {
      fixEmptyContentMessages: true,
    },
    responseFixes: {
      stripEmptyDeltaFields: false,
      failFastDeterministicErrors: true,
    },
  };
}

export const VERSION = '0.5.0';
