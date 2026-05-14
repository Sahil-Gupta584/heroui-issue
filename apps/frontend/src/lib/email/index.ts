import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import * as Sentry from "@sentry/tanstackstart-react";

const sesClient = new SESClient({
  region: process.env.AWS_SES_REGION || process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export async function sendEmail({
  to,
  cc,
  replyTo,
  subject,
  html,
  text,
}: {
  to: string | string[];
  cc?: string | string[];
  replyTo?: string | string[];
  subject: string;
  html: string;
  text?: string;
}) {
  const source = `Vera Intelligence <noreply@mails.veraai.in>`;

  const toAddresses = Array.isArray(to) ? to : [to];
  const ccAddresses = cc ? (Array.isArray(cc) ? cc : [cc]) : undefined;
  const replyToAddresses = replyTo ? (Array.isArray(replyTo) ? replyTo : [replyTo]) : undefined;

  const command = new SendEmailCommand({
    Destination: {
      ToAddresses: toAddresses,
      ...(ccAddresses && { CcAddresses: ccAddresses }),
    },
    Message: {
      Body: {
        Html: { Charset: 'UTF-8', Data: html },
        Text: text ? { Charset: 'UTF-8', Data: text } : undefined,
      },
      Subject: { Charset: 'UTF-8', Data: subject },
    },
    Source: source,
    ...(replyToAddresses && { ReplyToAddresses: replyToAddresses }),
  });

  try {
    const result = await sesClient.send(command);
    return result;
  } catch (error) {
    console.error('Error sending email via SES:', error);
    Sentry.captureException(error, {
      tags: { service: "aws-ses" },
      extra: { to, subject, source, region: process.env.AWS_SES_REGION }
    });
    throw error;
  }
}
