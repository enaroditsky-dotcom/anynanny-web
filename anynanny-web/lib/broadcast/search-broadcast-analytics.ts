/**
 * Analytics & BI limitation for Search Broadcast.
 *
 * AnyNanny has no product-analytics provider and no broadcast event table.
 * public.contact_events is a per parent-sitter contact funnel. Every row
 * requires a sitter id, and its event names are the inquiry and phone funnel.
 * It cannot record a parent-level broadcast submission, a recipient count,
 * a verified-parent exclusion count, a verification CTA click, a daily-limit
 * refusal, or verification attribution without inventing a sitter and
 * widening that privacy log.
 *
 * This feature does not send those events and does not add a provider.
 * Do not log phone numbers, identity document numbers, or Didit payloads
 * from the broadcast flow.
 */
export const SEARCH_BROADCAST_ANALYTICS_AVAILABLE = false;

export const SEARCH_BROADCAST_ANALYTICS_LIMITATION =
  "No product analytics provider is installed. contact_events is a parent-sitter contact funnel and is not used for search broadcast metrics. Broadcast submissions, recipient counts, verification exclusions, verification CTA clicks, daily-limit refusals, and verification attribution are not recorded.";
