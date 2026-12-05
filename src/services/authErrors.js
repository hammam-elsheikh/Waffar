export const AUTH_ERROR = Object.freeze({
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  EMAIL_TAKEN: 'EMAIL_TAKEN',
  ROLE_NOT_ALLOWED: 'ROLE_NOT_ALLOWED',
  BRANCH_INVALID: 'BRANCH_INVALID',
  VALIDATION: 'VALIDATION',
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  INVITE_INVALID: 'INVITE_INVALID',
  INVITE_EXPIRED: 'INVITE_EXPIRED',
  INVITE_USED: 'INVITE_USED',
  CURRENT_PASSWORD_WRONG: 'CURRENT_PASSWORD_WRONG',
  FORBIDDEN: 'FORBIDDEN',
  UNAUTHORIZED: 'UNAUTHORIZED',
  NETWORK: 'NETWORK',
  UNKNOWN: 'UNKNOWN',
});

/**
 * Error shape the UI relies on. A real API client should map its responses
 * (401 / 403 / 409 / 422 ...) to this same shape so pages never change.
 * `fields` optionally maps a form field name to a message.
 */
export class AuthError extends Error {
  constructor(code, message, fields = {}) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.fields = fields;
  }
}
