const nodemailer = require('nodemailer');
let sendgrid;
try {
  sendgrid = require('@sendgrid/mail');
} catch (e) {
  // optional dependency; will only be used if installed
  sendgrid = null;
}

/**
 * Create transporter for sending emails
 */
const createTransporter = () => {
  // Prefer SMTP transporter when SMTP env vars are present
  if (process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    return nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT || 587,
      secure: process.env.EMAIL_PORT === '465', // true for 465, false for other ports
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }

  // No SMTP config found - use development fallback (logs)
  console.warn('⚠️  Email configuration not found. Using development fallback.');
  return {
    sendMail: async (mailOptions) => {
      console.log('📧 EMAIL SENT (Development Mode):');
      console.log('From:', mailOptions.from);
      console.log('To:', mailOptions.to);
      console.log('Subject:', mailOptions.subject);
      console.log('Text:', mailOptions.text);
      if (mailOptions.html) {
        console.log('HTML:', mailOptions.html);
      }
      console.log('---');
      return { messageId: 'dev-' + Date.now() };
    }
  };
};

/**
 * Send email with error handling
 * @param {Object} options - Email options
 * @param {string} options.email - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.message - Email message
 * @param {string} options.html - HTML version of email (optional)
 */
const sendEmail = async (options) => {
  // Determine From header from env, with sensible defaults
  const fromAddress = process.env.EMAIL_FROM_ADDRESS || process.env.EMAIL_USER || 'noreply@urbanpulse.com';
  const fromName = process.env.EMAIL_FROM_NAME || 'UrbanPulse';
  const fromHeader = `${fromName} <${fromAddress}>`;

  // If SendGrid key is present and library is available, use it
  if (process.env.SENDGRID_API_KEY && sendgrid) {
    try {
      sendgrid.setApiKey(process.env.SENDGRID_API_KEY);
      const msg = {
        to: options.email,
        from: { email: fromAddress, name: fromName },
        subject: options.subject,
        text: options.message,
        html: options.html || options.message,
      };
      const result = await sendgrid.send(msg);
      console.log('✅ SendGrid email sent, result:', Array.isArray(result) ? result[0].statusCode : result.statusCode);
      return result;
    } catch (err) {
      console.error('❌ SendGrid send failed:', err?.message || err);
      // Fall through to SMTP/dev fallback
    }
  }

  // Fallback to SMTP transporter or dev-logger
  try {
    const transporter = createTransporter();

    const mailOptions = {
      from: fromHeader,
      to: options.email,
      subject: options.subject,
      text: options.message,
      html: options.html || options.message,
    };

    const result = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully:', result.messageId || result);
    return result;
  } catch (error) {
    console.error('❌ Email sending failed:', error.message || error);

    // In development, don't throw errors for email failures
    if (process.env.NODE_ENV === 'development') {
      console.log('📧 EMAIL FAILED (Development Mode - continuing):');
      console.log('To:', options.email);
      console.log('Subject:', options.subject);
      console.log('Error:', error.message || error);
      return { messageId: 'failed-' + Date.now() };
    }

    throw error;
  }
};

/**
 * Send welcome email
 * @param {string} email - User email
 * @param {string} username - Username
 */
const sendWelcomeEmail = async (email, username) => {
  const subject = 'Welcome to UrbanPulse!';
  const message = `
    Welcome to UrbanPulse, ${username}!
    
    Thank you for joining our community. We're excited to have you on board.
    
    Start exploring:
    - Report civic issues in your area
    - Participate in community polls
    - Join local events
    - Stay informed with real-time alerts
    
    Best regards,
    The UrbanPulse Team
  `;

  await sendEmail({ email, subject, message });
};

/**
 * Send email verification email
 * @param {string} email - User email
 * @param {string} username - Username
 * @param {string} verificationUrl - Verification URL
 */
const sendVerificationEmail = async (email, username, verificationUrl) => {
  const subject = 'Verify Your Email - UrbanPulse';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2563eb;">Welcome to UrbanPulse, ${username}!</h2>
      <p>Thank you for registering with UrbanPulse. To complete your registration, please verify your email address.</p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${verificationUrl}" 
           style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Verify Email Address
        </a>
      </div>
      
      <p>If the button doesn't work, you can copy and paste this link into your browser:</p>
      <p style="word-break: break-all; color: #6b7280;">${verificationUrl}</p>
      
      <p>This link will expire in 24 hours.</p>
      
      <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
      <p style="color: #6b7280; font-size: 14px;">
        If you didn't create an account with UrbanPulse, you can safely ignore this email.
      </p>
    </div>
  `;

  await sendEmail({ email, subject, message: html, html });
};

/**
 * Send password reset email
 * @param {string} email - User email
 * @param {string} username - Username
 * @param {string} resetUrl - Password reset URL
 */
const sendPasswordResetEmail = async (email, username, resetUrl) => {
  const subject = 'Password Reset Request - UrbanPulse';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #dc2626;">Password Reset Request</h2>
      <p>Hello ${username},</p>
      <p>You requested a password reset for your UrbanPulse account.</p>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${resetUrl}" 
           style="background-color: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
          Reset Password
        </a>
      </div>
      
      <p>If the button doesn't work, you can copy and paste this link into your browser:</p>
      <p style="word-break: break-all; color: #6b7280;">${resetUrl}</p>
      
      <p>This link will expire in 1 hour.</p>
      
      <p>If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
      
      <hr style="margin: 30px 0; border: none; border-top: 1px solid #e5e7eb;">
      <p style="color: #6b7280; font-size: 14px;">
        For security reasons, this link will expire in 1 hour.
      </p>
    </div>
  `;

  await sendEmail({ email, subject, message: html, html });
};

/**
 * Send issue status update email
 * @param {string} email - User email
 * @param {string} username - Username
 * @param {string} issueTitle - Issue title
 * @param {string} status - New status: 'Approved' | 'Rejected' | 'In Progress' | 'Resolved'
 */
const sendIssueStatusUpdateEmail = async (email, username, issueTitle, status) => {
  // Per-status styling and messaging
  const STATUS_CONFIG = {
    Approved: {
      accentColor: '#16a34a',
      bgColor:     '#f0fdf4',
      borderColor: '#bbf7d0',
      icon:        '✅',
      badge:       'Approved',
      badgeBg:     '#dcfce7',
      badgeColor:  '#15803d',
      headline:    'Your issue has been approved!',
      body:        'Great news — our admin team has reviewed and approved your report. It is now live on the platform and visible to the community.',
    },
    Rejected: {
      accentColor: '#dc2626',
      bgColor:     '#fff1f2',
      borderColor: '#fecaca',
      icon:        '❌',
      badge:       'Rejected',
      badgeBg:     '#fee2e2',
      badgeColor:  '#b91c1c',
      headline:    'Your issue could not be published',
      body:        'Unfortunately, your report did not meet our publishing guidelines and has been rejected. You may submit a revised version if the concern is still unresolved.',
    },
    'In Progress': {
      accentColor: '#d97706',
      bgColor:     '#fffbeb',
      borderColor: '#fde68a',
      icon:        '🔧',
      badge:       'In Progress',
      badgeBg:     '#fef3c7',
      badgeColor:  '#b45309',
      headline:    'Work has started on your issue',
      body:        'Our team is actively working on resolving the problem you reported. We will notify you again once it is fully resolved.',
    },
    Resolved: {
      accentColor: '#0284c7',
      bgColor:     '#f0f9ff',
      borderColor: '#bae6fd',
      icon:        '🎉',
      badge:       'Resolved',
      badgeBg:     '#e0f2fe',
      badgeColor:  '#0369a1',
      headline:    'Your issue has been resolved!',
      body:        'The problem you reported has been successfully resolved. Thank you for taking the time to report it — your contribution helps make our community better.',
    },
  };

  const cfg = STATUS_CONFIG[status] || {
    accentColor: '#6b7280',
    bgColor:     '#f9fafb',
    borderColor: '#e5e7eb',
    icon:        '📋',
    badge:       status,
    badgeBg:     '#f3f4f6',
    badgeColor:  '#374151',
    headline:    `Your issue status has changed to ${status}`,
    body:        'Your reported issue has been updated. Thank you for your contribution to UrbanPulse.',
  };

  const subject = `[UrbanPulse] Issue ${cfg.badge}: "${issueTitle}"`;

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">

        <!-- Header bar -->
        <tr>
          <td style="background:linear-gradient(135deg,#1e40af,#3b82f6);padding:28px 32px;">
            <p style="margin:0;color:#bfdbfe;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">UrbanPulse</p>
            <h1 style="margin:6px 0 0;color:#ffffff;font-size:22px;font-weight:700;">Issue Status Update</h1>
          </td>
        </tr>

        <!-- Status banner -->
        <tr>
          <td style="background:${cfg.bgColor};border-bottom:1px solid ${cfg.borderColor};padding:20px 32px;">
            <table cellpadding="0" cellspacing="0">
              <tr>
                <td style="font-size:32px;line-height:1;padding-right:14px;">${cfg.icon}</td>
                <td>
                  <span style="display:inline-block;background:${cfg.badgeBg};color:${cfg.badgeColor};font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;padding:3px 10px;border-radius:20px;border:1px solid ${cfg.borderColor};">${cfg.badge}</span>
                  <p style="margin:6px 0 0;font-size:17px;font-weight:700;color:#111827;">${cfg.headline}</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 16px;font-size:15px;color:#374151;">Hello <strong>${username}</strong>,</p>
            <p style="margin:0 0 20px;font-size:14px;color:#6b7280;line-height:1.6;">${cfg.body}</p>

            <!-- Issue card -->
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-left:4px solid ${cfg.accentColor};border-radius:8px;padding:14px 18px;margin-bottom:24px;">
              <p style="margin:0;font-size:11px;color:#9ca3af;text-transform:uppercase;letter-spacing:0.5px;font-weight:600;">Reported Issue</p>
              <p style="margin:6px 0 0;font-size:15px;font-weight:700;color:#111827;">${issueTitle}</p>
            </div>

            <p style="margin:0;font-size:14px;color:#6b7280;line-height:1.6;">
              Thank you for contributing to a better urban community. Every report makes a difference.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:18px 32px;">
            <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.6;">
              This is an automated notification from <strong style="color:#6b7280;">UrbanPulse</strong>. Please do not reply to this email.<br>
              You are receiving this because you have an active report on the platform.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>
  `.trim();

  // Plain-text fallback
  const message = `Hello ${username},\n\n${cfg.headline}\n\n${cfg.body}\n\nIssue: "${issueTitle}"\nStatus: ${cfg.badge}\n\nThank you,\nThe UrbanPulse Team`;

  await sendEmail({ email, subject, message, html });
};

/**
 * Send zone alert email when a new issue is reported in a subscribed zone
 * @param {string} email - Subscriber email
 * @param {string} username - Subscriber username
 * @param {string} zoneName - Human-readable zone name (e.g. "Banjara Hills")
 * @param {string} issueTitle - Title of the new issue
 * @param {string} issueCategory - Issue category
 */
const sendZoneAlertEmail = async (email, username, zoneName, issueTitle, issueCategory) => {
  const subject = `[UrbanPulse] New issue reported in ${zoneName}`;
  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:linear-gradient(135deg,#1e40af,#3b82f6);padding:28px 32px;">
            <p style="margin:0;color:#bfdbfe;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">UrbanPulse · Zone Alert</p>
            <h1 style="margin:6px 0 0;color:#ffffff;font-size:22px;font-weight:700;">New Issue in ${zoneName}</h1>
          </td>
        </tr>
        <tr>
          <td style="background:#eff6ff;border-bottom:1px solid #bfdbfe;padding:18px 32px;">
            <p style="margin:0;font-size:13px;color:#1d4ed8;">
              📍 A new civic issue has been reported in <strong>${zoneName}</strong>, one of your subscribed zones.
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 16px;font-size:15px;color:#374151;">Hello <strong>${username}</strong>,</p>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-left:4px solid #3b82f6;border-radius:8px;padding:14px 18px;margin-bottom:24px;">
              <p style="margin:0;font-size:11px;color:#9ca3af;text-transform:uppercase;letter-spacing:0.5px;font-weight:600;">Reported Issue</p>
              <p style="margin:6px 0 4px;font-size:15px;font-weight:700;color:#111827;">${issueTitle}</p>
              <p style="margin:0;font-size:12px;color:#6b7280;">Category: ${issueCategory || 'General'}</p>
            </div>
            <p style="margin:0;font-size:14px;color:#6b7280;line-height:1.6;">
              Log in to UrbanPulse to view the full report, upvote it, or add a comment.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:18px 32px;">
            <p style="margin:0;font-size:12px;color:#9ca3af;line-height:1.6;">
              You are receiving this because you subscribed to zone alerts for <strong style="color:#6b7280;">${zoneName}</strong>.<br>
              To manage your subscriptions, visit your Zone Subscriptions page on UrbanPulse.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();

  const message = `Hello ${username},\n\nA new issue has been reported in ${zoneName}, one of your subscribed zones.\n\nTitle: "${issueTitle}"\nCategory: ${issueCategory || 'General'}\n\nLog in to UrbanPulse to view the full report.\n\nThank you,\nThe UrbanPulse Team`;

  await sendEmail({ email, subject, message, html });
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendIssueStatusUpdateEmail,
  sendZoneAlertEmail,
}; 