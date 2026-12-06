export type RegexSafetyResult =
  | { readonly safe: true }
  | { readonly safe: false; readonly reason: string };

const MAX_REGEX_LENGTH = 300;

interface GroupFrame {
  hasQuantifierInside: boolean;
  hasAlternationInside: boolean;
}

function isQuantifierChar(ch: string | undefined): boolean {
  return ch === '+' || ch === '*' || ch === '{';
}

/**
 * Static AST/token validator banning catastrophic backtracking (ReDoS),
 * backreferences, and lookarounds without relying on non-existent JS timeouts.
 */
export function validateRegexSafety(pattern: string): RegexSafetyResult {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) {
    return {
      safe: false,
      reason: `Regex length must be between 1 and ${MAX_REGEX_LENGTH} chars`,
    };
  }

  try {
    // Verify JS RegExp syntax compiles cleanly.
    new RegExp(pattern, 'i');
  } catch (err) {
    return {
      safe: false,
      reason: err instanceof Error ? err.message : 'Invalid regex syntax',
    };
  }

  // Reject backreferences like \1 or \k<name>.
  for (let i = 0; i < pattern.length; i += 1) {
    if (pattern[i] === '\\') {
      const next = pattern[i + 1];
      if (next && ((next >= '1' && next <= '9') || next === 'k')) {
        return { safe: false, reason: 'Backreferences are forbidden' };
      }
      i += 1;
    }
  }

  const stack: GroupFrame[] = [];
  let inCharClass = false;

  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;

    if (ch === '\\') {
      i += 1;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      continue;
    }

    if (ch === '(') {
      const lookaheadPrefix = pattern.slice(i, i + 4);
      if (
        lookaheadPrefix.startsWith('(?=') ||
        lookaheadPrefix.startsWith('(?!') ||
        lookaheadPrefix.startsWith('(?<=') ||
        lookaheadPrefix.startsWith('(?<!')
      ) {
        return { safe: false, reason: 'Lookarounds are forbidden' };
      }
      stack.push({ hasQuantifierInside: false, hasAlternationInside: false });
      continue;
    }

    if (ch === '|') {
      const top = stack[stack.length - 1];
      if (top) {
        top.hasAlternationInside = true;
      }
      continue;
    }

    if (ch === ')') {
      const closed = stack.pop();
      const next = pattern[i + 1];
      if (closed && isQuantifierChar(next)) {
        if (closed.hasQuantifierInside || closed.hasAlternationInside) {
          return {
            safe: false,
            reason: 'Nested quantifiers or quantified alternations are forbidden',
          };
        }
        const parent = stack[stack.length - 1];
        if (parent) {
          parent.hasQuantifierInside = true;
        }
      } else if (closed) {
        const parent = stack[stack.length - 1];
        if (parent) {
          if (closed.hasQuantifierInside) {
            parent.hasQuantifierInside = true;
          }
          if (closed.hasAlternationInside) {
            parent.hasAlternationInside = true;
          }
        }
      }
      continue;
    }

    if (ch === '+' || ch === '*') {
      const top = stack[stack.length - 1];
      if (top) {
        top.hasQuantifierInside = true;
      }
      continue;
    }

    if (ch === '{') {
      const closeBrace = pattern.indexOf('}', i + 1);
      if (closeBrace > i + 1) {
        const inner = pattern.slice(i + 1, closeBrace);
        if (/^\d+(?:,\d*)?$/.test(inner)) {
          const top = stack[stack.length - 1];
          if (top) {
            top.hasQuantifierInside = true;
          }
        }
      }
    }
  }

  return { safe: true };
}
