const PLACEHOLDER_EMAIL_SUFFIX = 'sin-email.invalid';

/** Customers stored with this placeholder address cannot receive any customer email. */
export function isPlaceholderCustomerEmail(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase().endsWith(PLACEHOLDER_EMAIL_SUFFIX);
}
