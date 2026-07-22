const { Resend } = require("resend");
const nodemailer = require("nodemailer");
const { EMAIL_USER, EMAIL_PASS, RESEND_API_KEY, RESEND_FROM_EMAIL } = require("../config/env");

/**
 * Helper to get active Resend instance if valid API key is present
 */
const getResendInstance = () => {
  if (
    RESEND_API_KEY &&
    typeof RESEND_API_KEY === "string" &&
    RESEND_API_KEY.trim() !== "" &&
    !RESEND_API_KEY.includes("your_resend_api_key")
  ) {
    return new Resend(RESEND_API_KEY.trim());
  }
  return null;
};

/**
 * Send OTP Email via Resend SDK (with automatic Nodemailer/Ethereal fallback)
 * @param {string} toEmail - Recipient email address
 * @param {string} otpCode - 6-digit verification code
 * @param {boolean} isNurse - Role identifier for styling and title
 */
const sendEmailOtp = async (toEmail, otpCode, isNurse = true) => {
  const roleTitle = isNurse ? "Nurse" : "Patient";
  const brandColor = isNurse ? "#0d9488" : "#0b57d0";
  const bgColor = isNurse ? "#ccfbf1" : "#f0f6ff";

  const emailHtml = `
    <div style="font-family:'Segoe UI',Roboto,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="color:${brandColor};font-size:24px;margin:0;font-weight:800;">DialNurse.ai</h1>
        <p style="color:#64748b;font-size:13px;margin-top:4px;">Secure Account Verification</p>
      </div>
      <div style="background:#f8fafc;padding:20px;border-radius:12px;text-align:center;border:1px solid #f1f5f9;">
        <p style="font-size:14px;color:#334155;margin-top:0;">Your 6-digit verification OTP code is:</p>
        <div style="font-size:32px;font-weight:800;letter-spacing:6px;color:${brandColor};background:${bgColor};padding:14px 24px;border-radius:10px;display:inline-block;margin:12px 0;">
          ${otpCode}
        </div>
        <p style="color:#64748b;font-size:12.5px;margin-bottom:0;">This code is valid for <strong>10 minutes</strong>. Please do not share it with anyone.</p>
      </div>
      <p style="color:#94a3b8;font-size:11.5px;text-align:center;margin-top:20px;">If you did not request this code, you can safely ignore this email.</p>
    </div>
  `;

  const subject = `[DialNurse.ai] Your ${roleTitle} Verification Code: ${otpCode}`;
  const resend = getResendInstance();

  // 1. Try sending via Resend API
  if (resend) {
    try {
      const from = RESEND_FROM_EMAIL || "DialNurse.ai <onboarding@resend.dev>";
      const { data, error } = await resend.emails.send({
        from: from,
        to: [toEmail],
        subject: subject,
        html: emailHtml,
      });

      if (error) {
        console.error("❌ [RESEND ERROR]:", error);
        throw new Error(error.message || JSON.stringify(error));
      }

      console.log(`📧 [RESEND SUCCESS] Sent OTP email to ${toEmail}. ID: ${data?.id}`);
      return { success: true, provider: "resend", data };
    } catch (err) {
      console.warn(`⚠️ [RESEND FAILED] Falling back to SMTP/Nodemailer: ${err.message}`);
    }
  } else {
    console.log(`ℹ️ [RESEND] API key not configured or using default placeholder. Falling back to SMTP/Nodemailer.`);
  }

  // 2. Fallback: Nodemailer (Gmail or Ethereal test inbox)
  let transporter;
  let fromEmail = EMAIL_USER;

  if (EMAIL_USER && EMAIL_PASS && EMAIL_USER !== "your_email@gmail.com") {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: EMAIL_USER, pass: EMAIL_PASS },
    });
  } else {
    // Automatic fallback to Ethereal SMTP test account
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    fromEmail = testAccount.user;
  }

  const info = await transporter.sendMail({
    from: `"DialNurse.ai" <${fromEmail}>`,
    to: toEmail,
    subject: subject,
    html: emailHtml,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log(`📧 [ETHEREAL EMAIL SENT] Preview email inbox at: ${previewUrl}`);
  }
  return { success: true, provider: "nodemailer", info, previewUrl };
};

/**
 * Send Password Reset Email via Resend SDK (with automatic Nodemailer/Ethereal fallback)
 * @param {string} toEmail - Recipient email address
 * @param {string} resetToken - Raw reset token
 * @param {string} origin - Origin domain (e.g. http://localhost:5175)
 * @param {boolean} isNurse - Role identifier for styling and title
 */
const sendResetEmail = async (toEmail, resetToken, origin = "http://localhost:5175", isNurse = true) => {
  const roleTitle = isNurse ? "Nurse" : "Patient";
  const brandColor = isNurse ? "#0d9488" : "#0b57d0";
  const baseUrl = origin && origin !== "null" ? origin : "http://localhost:5175";
  const resetLink = `${baseUrl}/reset-password?token=${resetToken}&role=${isNurse ? "nurse" : "patient"}`;

  const emailHtml = `
    <div style="font-family:'Segoe UI',Roboto,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="color:${brandColor};font-size:24px;margin:0;font-weight:800;">DialNurse.ai</h1>
        <p style="color:#64748b;font-size:13px;margin-top:4px;">Password Reset Request</p>
      </div>
      <div style="background:#f8fafc;padding:24px;border-radius:12px;text-align:center;border:1px solid #f1f5f9;">
        <p style="font-size:14px;color:#334155;margin-top:0;">You requested to reset your password for your <strong>${roleTitle}</strong> account.</p>
        <p style="font-size:13px;color:#64748b;margin-bottom:20px;">Click the button below to set a new password. This link is valid for <strong>15 minutes</strong>.</p>
        <a href="${resetLink}" target="_blank" style="background:${brandColor};color:#ffffff;padding:12px 28px;text-decoration:none;font-weight:600;font-size:14px;border-radius:10px;display:inline-block;box-shadow:0 4px 12px rgba(0,0,0,0.1);">
          Reset Password
        </a>
        <p style="color:#94a3b8;font-size:11.5px;margin-top:20px;word-break:break-all;">Or copy and paste this link into your browser:<br/><a href="${resetLink}" style="color:${brandColor};">${resetLink}</a></p>
      </div>
      <p style="color:#94a3b8;font-size:11.5px;text-align:center;margin-top:20px;">If you did not request a password reset, please ignore this email.</p>
    </div>
  `;

  const subject = `[DialNurse.ai] Password Reset Request`;
  const resend = getResendInstance();

  if (resend) {
    try {
      const from = RESEND_FROM_EMAIL || "DialNurse.ai <onboarding@resend.dev>";
      const { data, error } = await resend.emails.send({
        from: from,
        to: [toEmail],
        subject: subject,
        html: emailHtml,
      });

      if (error) {
        console.error("❌ [RESEND ERROR]:", error);
        throw new Error(error.message || JSON.stringify(error));
      }

      console.log(`📧 [RESEND SUCCESS] Sent Password Reset email to ${toEmail}. ID: ${data?.id}`);
      return { success: true, provider: "resend", data };
    } catch (err) {
      console.warn(`⚠️ [RESEND FAILED] Falling back to SMTP/Nodemailer: ${err.message}`);
    }
  }

  let transporter;
  let fromEmail = EMAIL_USER;

  if (EMAIL_USER && EMAIL_PASS && EMAIL_USER !== "your_email@gmail.com") {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: EMAIL_USER, pass: EMAIL_PASS },
    });
  } else {
    const testAccount = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    fromEmail = testAccount.user;
  }

  const info = await transporter.sendMail({
    from: `"DialNurse.ai" <${fromEmail}>`,
    to: toEmail,
    subject: subject,
    html: emailHtml,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info);
  if (previewUrl) {
    console.log(`📧 [ETHEREAL EMAIL SENT] Preview password reset email at: ${previewUrl}`);
  }
  return { success: true, provider: "nodemailer", info, previewUrl };
};

module.exports = { sendEmailOtp, sendResetEmail };

