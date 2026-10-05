// Helpers for "how old is this value?" and "should we flag it?".
// These only look at timestamps. They never read or change a condition's value
// beyond checking whether it is null.

// Used only if a metric doesn't say its own limit. Each metric normally carries
// stale_after_hours, set by the pipeline, which knows how often each source updates.
export const DEFAULT_STALE_AFTER_HOURS = 12;

// Prefer when the source says the measurement was taken; fall back to when we fetched it.
export function referenceTime(metric) {
  return metric?.observed_at ?? metric?.fetched_at ?? null;
}

export function ageInHours(isoTimestamp, now) {
  if (!isoTimestamp) return null;
  return (now - new Date(isoTimestamp)) / (1000 * 60 * 60);
}

export function formatAge(isoTimestamp, now) {
  const hours = ageInHours(isoTimestamp, now);
  if (hours === null) return 'unknown age';
  if (hours < 1 / 60) return 'just now';
  if (hours < 1) return `${Math.round(hours * 60)}m ago`;
  if (hours < 48) return `${Math.round(hours)}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// Returns null if the value is fine, or a short reason it should be flagged.
export function staleReason(metric, now) {
  if (!metric) return 'missing from file';
  if (metric.value === null) return 'missing';
  const hours = ageInHours(referenceTime(metric), now);
  if (hours === null) return 'no timestamp';
  const limit = metric.stale_after_hours ?? DEFAULT_STALE_AFTER_HOURS;
  if (hours > limit) return `older than ${limit}h`;
  return null;
}
