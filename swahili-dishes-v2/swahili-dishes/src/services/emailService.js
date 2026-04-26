'use strict';

const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    pool: true,
    maxConnections: 5,
  });

  return transporter;
}

async function sendEmail({ to, subject, html, text }) {
  if (process.env.NODE_ENV === 'test') {
    logger.info(`[TEST] Email skipped: to=${to} subject=${subject}`);
    return true;
  }

  try {
    const info = await getTransporter().sendMail({
      from: `${process.env.EMAIL_FROM_NAME || 'Swahili Dishes'} <${process.env.EMAIL_FROM}>`,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]+>/g, ''),
    });
    logger.info({ event: 'email_sent', to, subject, messageId: info.messageId });
    return true;
  } catch (err) {
    logger.error({ event: 'email_failed', to, subject, error: err.message });
    return false;
  }
}

// ── Email Templates
const templates = {
  base: (content, preheader = '') => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Swahili Dishes</title>
  <style>
    body{margin:0;padding:0;background:#FAF7F2;font-family:'DM Sans',Arial,sans-serif;color:#1E1A16;}
    .wrapper{max-width:600px;margin:0 auto;padding:24px 16px;}
    .card{background:#fff;border-radius:16px;padding:40px;box-shadow:0 2px 16px rgba(140,80,50,0.08);}
    .logo{font-size:24px;font-weight:700;color:#C1634F;margin-bottom:24px;display:block;}
    h1{font-size:26px;color:#1E1A16;margin:0 0 12px;}
    p{font-size:15px;line-height:1.7;color:#5A4E42;margin:0 0 16px;}
    .btn{display:inline-block;background:#C1634F;color:#FAF7F2;padding:14px 32px;border-radius:999px;text-decoration:none;font-weight:600;font-size:15px;margin:8px 0;}
    .footer{text-align:center;font-size:12px;color:#9B8E82;margin-top:24px;line-height:1.6;}
    .divider{border:none;border-top:1px solid #DDD5C9;margin:24px 0;}
    .badge{display:inline-block;background:rgba(193,99,79,0.1);color:#8F3D2D;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;}
  </style>
</head>
<body>
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;">${preheader}</div>` : ''}
  <div class="wrapper">
    <a class="logo" href="${process.env.APP_URL}">🌊 Swahili Dishes</a>
    <div class="card">${content}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Swahili Dishes · Nairobi, Kenya</p>
      <p>You're receiving this because you have an account with us.<br/>
      <a href="${process.env.APP_URL}/unsubscribe" style="color:#C1634F;">Unsubscribe</a></p>
    </div>
  </div>
</body>
</html>`,

  verifyEmail: (firstName, verifyUrl) => templates.base(`
    <h1>Verify your email, ${firstName} 👋</h1>
    <p>Welcome to Swahili Dishes! Click below to confirm your email address and activate your account.</p>
    <a href="${verifyUrl}" class="btn">Verify Email →</a>
    <hr class="divider"/>
    <p style="font-size:13px;color:#9B8E82;">Link expires in 24 hours. If you didn't create an account, ignore this email.</p>
  `, 'Confirm your email to start ordering'),

  resetPassword: (firstName, resetUrl) => templates.base(`
    <h1>Reset your password</h1>
    <p>Hi ${firstName}, we received a request to reset your Swahili Dishes password.</p>
    <a href="${resetUrl}" class="btn">Reset Password →</a>
    <hr class="divider"/>
    <p style="font-size:13px;color:#9B8E82;">Link expires in 10 minutes. If you didn't request this, your account is safe — ignore this email.</p>
  `, 'Reset your password'),

  orderConfirmation: (firstName, order) => templates.base(`
    <h1>Order Confirmed! 🎉</h1>
    <p>Hi ${firstName}, we've received your order and our chefs are getting started.</p>
    <div style="background:#FAF7F2;border-radius:12px;padding:20px;margin:16px 0;">
      <p style="margin:0;font-weight:600;font-size:16px;">Order #${order.orderNumber}</p>
      <p style="margin:4px 0 0;color:#9B8E82;font-size:13px;">Estimated delivery: ${order.delivery?.estimatedMinutes || 30} minutes</p>
    </div>
    <p><strong>Items ordered:</strong></p>
    ${order.items.map((i) => `<p style="margin:4px 0;">• ${i.name} × ${i.quantity} — KES ${i.subtotal.toLocaleString()}</p>`).join('')}
    <hr class="divider"/>
    <p><strong>Total: KES ${order.total.toLocaleString()}</strong></p>
    <p>Payment: ${order.payment.method.toUpperCase()}</p>
    <a href="${process.env.APP_URL}/orders/${order._id}" class="btn">Track Order →</a>
  `, `Your order #${order.orderNumber} is confirmed`),

  pointsExpiry: (firstName, points, expiresAt) => templates.base(`
    <h1>Your Pwani Points expire soon ⏳</h1>
    <p>Hi ${firstName}, you have <strong>${points} Pwani Points</strong> expiring on <strong>${new Date(expiresAt).toLocaleDateString('en-KE', { dateStyle: 'long' })}</strong>.</p>
    <p>Place an order to keep your points alive and unlock more coastal rewards.</p>
    <a href="${process.env.APP_URL}/menu" class="btn">Order Now →</a>
    <hr class="divider"/>
    <p style="font-size:13px;color:#9B8E82;">Points worth KES ${(points * 0.5).toLocaleString()} in redemption value.</p>
  `, `${points} points expiring — use them before they're gone`),
};

// ── Send helpers
async function sendVerificationEmail(user, token) {
  const url = `${process.env.APP_URL}/api/v1/auth/verify-email/${token}`;
  return sendEmail({
    to: user.email,
    subject: 'Verify your Swahili Dishes email',
    html: templates.verifyEmail(user.firstName, url),
  });
}

async function sendPasswordResetEmail(user, token) {
  const url = `${process.env.APP_URL}/reset-password/${token}`;
  return sendEmail({
    to: user.email,
    subject: 'Reset your Swahili Dishes password',
    html: templates.resetPassword(user.firstName, url),
  });
}

async function sendOrderConfirmationEmail(user, order) {
  return sendEmail({
    to: user.email,
    subject: `Order Confirmed — #${order.orderNumber}`,
    html: templates.orderConfirmation(user.firstName, order),
  });
}

async function sendPointsExpiryEmail(user) {
  return sendEmail({
    to: user.email,
    subject: `⏳ Your ${user.loyalty.points} Pwani Points expire soon`,
    html: templates.pointsExpiry(user.firstName, user.loyalty.points, user.loyalty.pointsExpiresAt),
  });
}

module.exports = {
  sendEmail,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendOrderConfirmationEmail,
  sendPointsExpiryEmail,
};
