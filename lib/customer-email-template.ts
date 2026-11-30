import 'server-only';
import { prisma } from '@jssprz/ludo2go-database';

export const CUSTOMER_EMAIL_SENDER_NAME = 'Jobys - Juegos de Mesa';

export type StoredCustomerEmailTemplate = {
  subjectTemplate: string;
  htmlTemplate: string;
  textTemplate: string | null;
  fromName: string | null;
  fromEmail: string | null;
  replyToEmail: string | null;
};

/** Returns null when the template is absent or unreadable so callers can send built-in content. */
export async function loadCustomerEmailTemplate(
  key: string,
  locale = 'es-CL'
): Promise<StoredCustomerEmailTemplate | null> {
  try {
    return await prisma.emailTemplate.findUnique({ where: { key_locale: { key, locale } } });
  } catch {
    console.error(`Email template ${key} unavailable; using built-in content.`);
    return null;
  }
}

/** The configured RESEND_FROM_EMAIL stays authoritative unless the template sets its own sender address. */
export function customerTemplateSender(
  template: Pick<StoredCustomerEmailTemplate, 'fromName' | 'fromEmail'> | null,
  configured: string | undefined
): string {
  const address = configured?.trim() || 'no-reply@jobys.cl';
  if (!template?.fromEmail && address.includes('<')) return address;
  return `${template?.fromName?.trim() || CUSTOMER_EMAIL_SENDER_NAME} <${template?.fromEmail || address}>`;
}
