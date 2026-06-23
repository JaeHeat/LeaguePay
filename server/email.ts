// Resend integration for transactional emails
import { Resend } from "resend";

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

let connectionSettings: any;

async function getCredentials() {
  // Standard env vars (Railway / any host) take priority; the Replit connector is the fallback.
  if (process.env.RESEND_API_KEY) {
    return {
      apiKey: process.env.RESEND_API_KEY,
      fromEmail: process.env.RESEND_FROM_EMAIL || "LeaguePay <noreply@resend.dev>",
    };
  }

  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? "depl " + process.env.WEB_REPL_RENEWAL
      : null;

  if (!xReplitToken) {
    throw new Error("X-Replit-Token not found for repl/depl");
  }

  connectionSettings = await fetch(
    "https://" + hostname + "/api/v2/connection?include_secrets=true&connector_names=resend",
    {
      headers: {
        Accept: "application/json",
        "X-Replit-Token": xReplitToken,
      },
    }
  )
    .then((res) => res.json())
    .then((data) => data.items?.[0]);

  if (!connectionSettings || !connectionSettings.settings.api_key) {
    throw new Error("Resend not connected");
  }
  return {
    apiKey: connectionSettings.settings.api_key,
    fromEmail: connectionSettings.settings.from_email,
  };
}

// WARNING: Never cache this client. Tokens expire.
async function getUncachableResendClient() {
  const { apiKey, fromEmail } = await getCredentials();
  return {
    client: new Resend(apiKey),
    fromEmail,
  };
}

export async function sendPasswordResetEmail(
  toEmail: string,
  resetUrl: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();

    await client.emails.send({
      from: fromEmail || "LeaguePay <noreply@resend.dev>",
      to: toEmail,
      subject: "Reset Your LeaguePay Password",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <h2 style="color: #1a1a1a; margin-bottom: 16px;">Reset Your Password</h2>
          <p style="color: #4a4a4a; line-height: 1.6;">
            We received a request to reset your LeaguePay password. Click the button below to choose a new password.
          </p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${resetUrl}" style="background-color: #2563eb; color: white; padding: 12px 32px; border-radius: 6px; text-decoration: none; font-weight: 600; display: inline-block;">
              Reset Password
            </a>
          </div>
          <p style="color: #6b6b6b; font-size: 14px; line-height: 1.5;">
            This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email.
          </p>
          <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
          <p style="color: #999; font-size: 12px;">LeaguePay — Fantasy Sports Payment Platform</p>
        </div>
      `,
    });

    console.log(`[Email] Password reset email sent to ${toEmail}`);
    return true;
  } catch (error) {
    console.error("[Email] Failed to send password reset email:", error);
    return false;
  }
}

export async function sendVerificationEmail(
  toEmail: string,
  verifyUrl: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    await client.emails.send({
      from: fromEmail || "LeaguePay <noreply@resend.dev>",
      to: toEmail,
      subject: "Verify your LeaguePay email",
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <h2 style="color: #1a1a1a; margin-bottom: 16px;">Confirm your email</h2>
          <p style="color: #4a4a4a; line-height: 1.6;">
            Welcome to LeaguePay! Confirm your email so you can collect dues and cash out winnings.
          </p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${verifyUrl}" style="background-color: #16a34a; color: white; padding: 12px 32px; border-radius: 6px; text-decoration: none; font-weight: 600; display: inline-block;">
              Verify Email
            </a>
          </div>
          <p style="color: #6b6b6b; font-size: 14px; line-height: 1.5;">This link expires in 24 hours.</p>
          <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
          <p style="color: #999; font-size: 12px;">LeaguePay — Fantasy Sports Payment Platform</p>
        </div>
      `,
    });
    console.log(`[Email] Verification email sent to ${toEmail}`);
    return true;
  } catch (error) {
    console.error("[Email] Failed to send verification email:", error);
    return false;
  }
}

export async function sendPaymentInvoiceEmail(
  toEmail: string,
  memberName: string,
  leagueName: string,
  amount: string,
  paymentUrl: string,
  dueDate?: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    await client.emails.send({
      from: fromEmail || "LeaguePay <noreply@resend.dev>",
      to: toEmail,
      subject: `Payment Due: ${leagueName} — ${amount}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <h2 style="color: #1a1a1a; margin-bottom: 8px;">League Dues Invoice</h2>
          <p style="color: #4a4a4a; line-height: 1.6;">Hi ${escapeHtml(memberName)},</p>
          <p style="color: #4a4a4a; line-height: 1.6;">Your commissioner has sent you a payment invoice for <strong>${escapeHtml(leagueName)}</strong>.</p>
          <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; margin: 24px 0;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <span style="color: #6b6b6b;">League:</span><strong>${escapeHtml(leagueName)}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
              <span style="color: #6b6b6b;">Amount Due:</span><strong style="color: #2563eb;">${escapeHtml(amount)}</strong>
            </div>
            ${dueDate ? `<div style="display: flex; justify-content: space-between;"><span style="color: #6b6b6b;">Due By:</span><strong>${escapeHtml(dueDate)}</strong></div>` : ""}
          </div>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${escapeHtml(paymentUrl)}" style="background-color: #2563eb; color: white; padding: 12px 32px; border-radius: 6px; text-decoration: none; font-weight: 600; display: inline-block;">
              Pay Now
            </a>
          </div>
          <p style="color: #6b6b6b; font-size: 14px;">
            Paying with your LeaguePay wallet waives the 3.99% processing fee.
          </p>
          <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
          <p style="color: #999; font-size: 12px;">LeaguePay — Fantasy Sports Payment Platform</p>
        </div>
      `,
    });
    console.log(`[Email] Invoice sent to ${toEmail}`);
    return true;
  } catch (error) {
    console.error("[Email] Failed to send invoice email:", error);
    return false;
  }
}

export async function sendReceiptEmail(
  toEmail: string,
  memberName: string,
  leagueName: string,
  amount: string,
  confirmationNumber: string,
  paidAt: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    await client.emails.send({
      from: fromEmail || "LeaguePay <noreply@resend.dev>",
      to: toEmail,
      subject: `Payment Receipt — ${leagueName}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
          <h2 style="color: #1a1a1a; margin-bottom: 8px;">✅ Payment Confirmed</h2>
          <p style="color: #4a4a4a; line-height: 1.6;">Hi ${escapeHtml(memberName)}, your payment was received successfully.</p>
          <div style="background: #f8f9fa; border-radius: 8px; padding: 20px; margin: 24px 0;">
            <div style="margin-bottom: 8px;"><span style="color: #6b6b6b;">League:</span> <strong>${escapeHtml(leagueName)}</strong></div>
            <div style="margin-bottom: 8px;"><span style="color: #6b6b6b;">Amount:</span> <strong>${escapeHtml(amount)}</strong></div>
            <div style="margin-bottom: 8px;"><span style="color: #6b6b6b;">Date:</span> <strong>${escapeHtml(paidAt)}</strong></div>
            <div><span style="color: #6b6b6b;">Confirmation #:</span> <strong style="font-family: monospace;">${escapeHtml(confirmationNumber)}</strong></div>
          </div>
          <p style="color: #6b6b6b; font-size: 14px;">Keep this email as your payment record. Your commissioner has been notified.</p>
          <hr style="border: none; border-top: 1px solid #e5e5e5; margin: 24px 0;" />
          <p style="color: #999; font-size: 12px;">LeaguePay — Fantasy Sports Payment Platform</p>
        </div>
      `,
    });
    console.log(`[Email] Receipt forwarded to ${toEmail}`);
    return true;
  } catch (error) {
    console.error("[Email] Failed to forward receipt:", error);
    return false;
  }
}

export async function sendGenericEmail(
  toEmail: string,
  subject: string,
  html: string
): Promise<boolean> {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    await client.emails.send({
      from: fromEmail || "LeaguePay <noreply@resend.dev>",
      to: toEmail,
      subject,
      html,
    });
    return true;
  } catch (error) {
    console.error("[Email] Failed to send generic email:", error);
    return false;
  }
}
