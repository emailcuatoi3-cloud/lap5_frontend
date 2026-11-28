import nodemailer from "nodemailer";

function buildTransporter() {
    const user = (process.env.MAIL_USER || process.env.SMTP_USER)?.trim();
    // Loại bỏ khoảng trắng thường có trong App Password của Google (ví dụ: 'itiv ajfw azen hlvx' -> 'itivajfwazenhlvx')
    const pass = (process.env.MAIL_PASS || process.env.SMTP_PASS)?.replace(/\s+/g, "");

    if (user && pass) {
        const port = Number(process.env.MAIL_PORT || process.env.SMTP_PORT) || 587;
        const host = (process.env.MAIL_HOST || process.env.SMTP_HOST)?.trim() || "smtp.gmail.com";
        const secure = (process.env.MAIL_SECURE || process.env.SMTP_SECURE) === "true" || port === 465;
        return {
            mode: "smtp",
            transporter: nodemailer.createTransport({
                host,
                port,
                secure,
                auth: { user, pass },
            }),
        };
    }

    if (process.env.SMTP_REQUIRED === "true") {
        throw new Error("Thiếu cấu hình SMTP_USER / SMTP_PASS trong server/.env");
    }

    return {
        mode: "json-dev",
        transporter: nodemailer.createTransport({ jsonTransport: true }),
    };
}

function escapeHtml(text) {
    return String(text || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/**
 * Gửi email chứa mã OTP đặt lại mật khẩu bằng Nodemailer.
 * - Khi có SMTP_USER/SMTP_PASS trong server/.env: gửi email thật qua SMTP.
 * - Khi chưa cấu hình SMTP ở môi trường dev: dùng jsonTransport của Nodemailer và log ra console server.
 */
export async function sendPasswordResetOtpEmail({
    to,
    name = "",
    otp,
    expiresMinutes = 5,
    transporterOverride = null,
}) {
    const { mode, transporter } = transporterOverride
        ? { mode: "custom", transporter: transporterOverride }
        : buildTransporter();

    const user = (process.env.MAIL_USER || process.env.SMTP_USER)?.trim();
    const from =
        (process.env.MAIL_FROM || process.env.SMTP_FROM)?.trim() ||
        (user ? `"Shop Support" <${user}>` : '"Shop Support" <no-reply@localhost>');

    const displayName = escapeHtml(name || to);
    const safeOtp = escapeHtml(otp);

    const subject = "Mã OTP đặt lại mật khẩu";
    const text = [
        `Xin chào ${name || to},`,
        "",
        `Mã OTP đặt lại mật khẩu của bạn là: ${otp}`,
        `Mã có hiệu lực trong ${expiresMinutes} phút. Không chia sẻ mã này cho bất kỳ ai.`,
        "",
        "Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.",
    ].join("\n");

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="margin-top: 0; color: #0d6efd;">Yêu cầu đặt lại mật khẩu</h2>
        <p>Xin chào <strong>${displayName}</strong>,</p>
        <p>Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Vui lòng nhập mã OTP bên dưới:</p>
        <div style="margin: 20px 0; padding: 16px; background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 8px; text-align: center;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f172a;">${safeOtp}</span>
        </div>
        <p style="color: #475569; font-size: 14px;">Mã OTP có hiệu lực trong <strong>${expiresMinutes} phút</strong>. Tuyệt đối không chia sẻ mã này cho người khác.</p>
        <p style="color: #94a3b8; font-size: 12px; margin-bottom: 0;">Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p>
      </div>
    `;

    const info = await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html,
    });

    if (mode === "json-dev") {
        console.info(`[mailer:dev] Chưa cấu hình SMTP -> OTP cho ${to}: ${otp} (hết hạn sau ${expiresMinutes} phút)`);
    }

    return {
        mode,
        messageId: info?.messageId || null,
    };
}
