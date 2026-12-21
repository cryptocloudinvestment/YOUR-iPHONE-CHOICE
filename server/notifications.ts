import nodemailer from 'nodemailer';
import {
  OFFICIAL_CONTACT_EMAIL,
  ORDER_STATUS_LABELS,
  type NotificationResult,
  type OrderRecord,
} from '../shared/types.ts';

export function isEmailNotificationConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

/**
 * Attempts to send an order status update email via real SMTP credentials.
 * Never fakes delivery: if SMTP environment variables are not configured or
 * sending fails, returns an honest result detailing why.
 */
export async function sendOrderStatusEmail(
  order: OrderRecord,
  note: string,
): Promise<NotificationResult> {
  if (!isEmailNotificationConfigured()) {
    return {
      sent: false,
      configured: false,
      recipient: order.customerEmail,
      reason: 'Email notifications are not configured on the server (SMTP credentials not set).',
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
    const fromAddress = process.env.SMTP_FROM?.trim() || OFFICIAL_CONTACT_EMAIL;

    const textLines = [
      `Hello ${order.customerName},`,
      '',
      `Your order ${order.orderNumber} with YOUR iPHONE CHOICE has been updated to: ${statusLabel}.`,
      note ? `Note: ${note}` : '',
      '',
      `Order Total: ${order.totalDisplayAmount} ${order.currency} (Store Base: ${order.baseTotal} ${order.baseCurrency})`,
      `Payment Status: ${order.paymentStatus}`,
      '',
      `If you have any questions, reply to ${OFFICIAL_CONTACT_EMAIL}.`,
      '',
      'YOUR iPHONE CHOICE',
    ].filter((line) => line !== undefined);

    await transporter.sendMail({
      from: fromAddress,
      to: order.customerEmail,
      subject: `Order ${order.orderNumber} — ${statusLabel} | YOUR iPHONE CHOICE`,
      text: textLines.join('\n'),
    });

    return {
      sent: true,
      configured: true,
      recipient: order.customerEmail,
    };
  } catch (err) {
    return {
      sent: false,
      configured: true,
      recipient: order.customerEmail,
      reason:
        err instanceof Error
          ? `SMTP send failed: ${err.message}`
          : 'SMTP send failed due to an unexpected mail server error.',
    };
  }
}
