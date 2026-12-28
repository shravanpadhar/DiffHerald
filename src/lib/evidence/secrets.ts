const PATTERNS: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bgithub_pat_[A-Za-z0-9_]{10,}/g,
  /\bgh[pousr]_[A-Za-z0-9]{10,}/g,
  /\bsk-[A-Za-z0-9_-]{12,}/g,
  /\bgsk_[A-Za-z0-9]{12,}/g,
  /\bAKIA[A-Z0-9]{12,}/g,
  /\bAIza[A-Za-z0-9_-]{20,}/g,
  /\bpostgres(?:ql)?:\/\/[^\s:@/]+:[^\s@]+@\S+/gi,
  /\b(?:password|passwd|pwd|secret|api[_-]?key|access[_-]?token)\s*[=:]\s*["']?[^\s"',;]{4,}["']?/gi,
];

export const removeSecrets = (text: string) => PATTERNS.reduce((t, re) => t.replace(re, "[removed]"), text);
