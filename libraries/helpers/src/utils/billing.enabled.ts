// DISABLE_BILLING switches billing off even when the Stripe keys are set.
// Any value but empty, "false" or "0" keeps it on.
export const billingDisabled = () => {
  const value = (process.env.DISABLE_BILLING || '').trim().toLowerCase();
  return !!value && value !== 'false' && value !== '0';
};

// Billing (Stripe) is on when its key is set and it is not switched off.
// Without it the instance is self-hosted: no billing pages, no plans, no
// limits, every feature unlocked
export const billingEnabled = () => {
  return !!process.env.STRIPE_PUBLISHABLE_KEY && !billingDisabled();
};

// The servers decide plans, limits and credits on the Stripe keys themselves,
// so with billing switched off they are cleared once at startup, before
// anything reads them: every check then sees a self-hosted instance
export const applyBillingSwitch = () => {
  if (!billingDisabled()) {
    return;
  }

  for (const key of [
    'STRIPE_PUBLISHABLE_KEY',
    'STRIPE_SECRET_KEY',
    'STRIPE_SIGNING_KEY',
    'STRIPE_SIGNING_KEY_CONNECT',
  ]) {
    delete process.env[key];
  }
};
