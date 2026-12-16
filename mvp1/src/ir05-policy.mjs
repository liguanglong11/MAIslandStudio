// IR-05 server policy. The safety gate is default-on. There is no supported
// production switch that restores the old fail-open path.
export const IR05_POLICY_ENV = 'MVP1_IR05_MODE';
export const IR05_DEFAULT_MODE = 'ENFORCE';
export const IR05_POLICY_MODES = Object.freeze(['ENFORCE', 'SAFE_BLOCK']);
export const IR05_SAFE_BLOCK_CODE = 'IR05_SAFE_BLOCK';

export class Ir05PolicyConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'Ir05PolicyConfigurationError';
    this.code = 'IR05_POLICY_CONFIG_ERROR';
  }
}

export class Ir05SafetyBlockError extends Error {
  constructor(message = '安全匹配保护已生效，本次不展示候选。', feedbackMode = 'RETRYABLE_SAFETY_BLOCK') {
    super(message);
    this.name = 'Ir05SafetyBlockError';
    this.code = IR05_SAFE_BLOCK_CODE;
    this.feedback_mode = feedbackMode;
    this.retryable = feedbackMode === 'RETRYABLE_SAFETY_BLOCK';
  }
}

/** Resolve only ENFORCE or SAFE_BLOCK; absent means the safe default ENFORCE. */
export function resolveIr05Policy(env = process.env) {
  const raw = env ? env[IR05_POLICY_ENV] : undefined;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return Object.freeze({ mode: IR05_DEFAULT_MODE, source: 'default' });
  }
  const mode = String(raw).trim().toUpperCase();
  if (!IR05_POLICY_MODES.includes(mode)) {
    throw new Ir05PolicyConfigurationError(`Unsupported ${IR05_POLICY_ENV}. Only ENFORCE or SAFE_BLOCK are allowed; no OFF/LEGACY fallback exists.`);
  }
  return Object.freeze({ mode, source: 'env' });
}

export function normalizeIr05Policy(policy) {
  if (policy === undefined || policy === null) return resolveIr05Policy(process.env);
  if (typeof policy === 'string') {
    const mode = policy.trim().toUpperCase();
    if (!IR05_POLICY_MODES.includes(mode)) throw new Ir05PolicyConfigurationError(`Invalid IR-05 policy mode: ${policy}`);
    return Object.freeze({ mode, source: 'injected' });
  }
  if (typeof policy !== 'object' || typeof policy.mode !== 'string') {
    throw new Ir05PolicyConfigurationError('Invalid IR-05 policy object.');
  }
  const mode = policy.mode.trim().toUpperCase();
  if (!IR05_POLICY_MODES.includes(mode)) throw new Ir05PolicyConfigurationError('Only ENFORCE or SAFE_BLOCK are allowed.');
  return Object.freeze({ mode, source: policy.source || 'injected' });
}
