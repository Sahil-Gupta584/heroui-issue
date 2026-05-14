import { sendEmail } from './index';

const CC = 'data-deletions@veraai.in';
const REPLY_TO = 'data-deletions@veraai.in';

export async function sendDeletionRequestedEmail({
  adminEmails,
  tenantName,
  requestedByEmail,
  deletionDeadline,
  cancelUrl,
}: {
  adminEmails: string[];
  tenantName: string;
  requestedByEmail: string;
  deletionDeadline: Date;
  cancelUrl: string;
}) {
  if (adminEmails.length === 0) return;

  const deadlineStr = deletionDeadline.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #dc2626 0%, #991b1b 100%); padding: 30px; border-radius: 12px 12px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 22px;">⚠️ Data Deletion Requested</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
    <p style="margin-top: 0;">A data deletion request has been submitted for your organisation on Vera Intelligence.</p>
    <div style="background: #fef2f2; border: 1px solid #fecaca; padding: 20px; border-radius: 8px; margin: 20px 0;">
      <p style="margin: 0 0 8px 0;"><strong>Organisation:</strong> ${tenantName}</p>
      <p style="margin: 0 0 8px 0;"><strong>Requested by:</strong> ${requestedByEmail}</p>
      <p style="margin: 0;"><strong>Scheduled deletion date:</strong> ${deadlineStr}</p>
    </div>
    <p style="color: #6b7280; font-size: 14px;">All organisation data — including users, call recordings, transcripts, rules, and analytics — will be permanently deleted on this date.</p>
    <p style="color: #6b7280; font-size: 14px;">No calls are being captured or analyzed during this period.</p>
    <div style="text-align: center; margin: 30px 0;">
      <a href="${cancelUrl}" style="display: inline-block; background: #dc2626; color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 600;">
        Cancel Deletion Request
      </a>
    </div>
    <p style="color: #9ca3af; font-size: 12px; margin-bottom: 0;">
      If you did not request this deletion, please cancel it immediately and contact support.
    </p>
  </div>
  <div style="text-align: center; padding: 20px; color: #9ca3af; font-size: 12px;">
    <p style="margin: 0;">© ${new Date().getFullYear()} Vera Intelligence. All rights reserved.</p>
  </div>
</body>
</html>`;

  await sendEmail({
    to: adminEmails,
    cc: CC,
    replyTo: REPLY_TO,
    subject: `[Action Required] Data deletion scheduled for ${tenantName} on ${deadlineStr}`,
    html,
  });
}

export async function sendDeletionExecutedEmail({
  adminEmails,
  tenantName,
  executedAt,
}: {
  adminEmails: string[];
  tenantName: string;
  executedAt: Date;
}) {
  if (adminEmails.length === 0) return;

  const executedStr = executedAt.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #374151 0%, #111827 100%); padding: 30px; border-radius: 12px 12px 0 0;">
    <h1 style="color: white; margin: 0; font-size: 22px;">✓ Organisation Data Deleted</h1>
  </div>
  <div style="background: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
    <p style="margin-top: 0;">All data for your organisation has been permanently deleted from Vera Intelligence.</p>
    <div style="background: #f9fafb; border: 1px solid #e5e7eb; padding: 20px; border-radius: 8px; margin: 20px 0;">
      <p style="margin: 0 0 8px 0;"><strong>Organisation:</strong> ${tenantName}</p>
      <p style="margin: 0;"><strong>Deletion completed:</strong> ${executedStr}</p>
    </div>
    <p style="color: #6b7280; font-size: 14px;">The following data has been permanently erased:</p>
    <ul style="color: #6b7280; font-size: 14px;">
      <li>All users, sessions and account data</li>
      <li>All call recordings, transcripts and analysis</li>
      <li>All rules, knowledge files and SOP documents</li>
      <li>All metrics, audit logs and billing history</li>
      <li>All Mixpanel analytics data (GDPR erasure)</li>
    </ul>
    <p style="color: #9ca3af; font-size: 12px; margin-bottom: 0;">
      This action is irreversible. If you have any questions, contact data-deletions@veraai.in.
    </p>
  </div>
  <div style="text-align: center; padding: 20px; color: #9ca3af; font-size: 12px;">
    <p style="margin: 0;">© ${new Date().getFullYear()} Vera Intelligence. All rights reserved.</p>
  </div>
</body>
</html>`;

  await sendEmail({
    to: adminEmails,
    cc: CC,
    subject: `Organisation data deleted — ${tenantName}`,
    html,
  });
}
