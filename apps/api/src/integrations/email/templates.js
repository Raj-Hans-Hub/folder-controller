export const otpEmailTemplate = ({ name, otp, purpose, expiryMinutes }) => {
  const purposeText = {
    signup: 'complete your signup',
    login: 'complete your login',
    password_reset: 'reset your password'
  }[purpose] || 'verify your identity';

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Folder Controller - Verification Code</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background:#111827;padding:24px;text-align:center;">
              <h1 style="color:#ffffff;margin:0;font-size:20px;">Folder Controller</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:40px 32px;">
              <h2 style="color:#111827;margin:0 0 16px;font-size:22px;">Hi ${name},</h2>
              <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">
                Use the code below to ${purposeText}. This code will expire in ${expiryMinutes} minutes.
              </p>
              <div style="background:#f9fafb;border:2px dashed #d1d5db;border-radius:8px;padding:24px;text-align:center;margin:0 0 24px;">
                <span style="font-family:'Courier New',monospace;font-size:36px;font-weight:bold;color:#111827;letter-spacing:8px;">${otp}</span>
              </div>
              <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0 0 8px;">
                If you didn't request this code, you can safely ignore this email.
              </p>
              <p style="color:#6b7280;font-size:13px;line-height:1.6;margin:0;">
                Never share this code with anyone. Folder Controller staff will never ask for it.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;padding:20px 32px;text-align:center;border-top:1px solid #e5e7eb;">
              <p style="color:#9ca3af;font-size:12px;margin:0;">
                Folder Controller - AI-Powered Remote PC Folder Management
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  const text = `
Hi ${name},

Use this code to ${purposeText}: ${otp}

This code expires in ${expiryMinutes} minutes.

If you didn't request this, ignore this email.

Never share this code with anyone.

- Folder Controller
  `.trim();

  return { html, text };
};