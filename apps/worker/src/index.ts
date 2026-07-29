/**
 * Public-demo entrypoint.
 *
 * Production composition injects concrete Supabase/Postgres, LLM, audit, and
 * vendor adapters into JobRunner. Those credentials and target-specific
 * implementations are intentionally excluded from this sanitized repository.
 */
console.log(
  'Pricing worker architecture demo: inject deployment adapters in the private composition root.',
);
