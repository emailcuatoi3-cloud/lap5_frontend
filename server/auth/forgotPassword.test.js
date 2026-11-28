import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import bcrypt from "bcryptjs";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lap5-forgot-test-"));
const tempDbPath = path.join(tempDir, "db.json");
fs.writeFileSync(tempDbPath, JSON.stringify({ users: [], passwordResetOtps: [], products: [] }, null, 2));

process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";

const { db } = await import("../db.js");
const { createAuthRouter } = await import("./routes.js");
const { createPasswordResetOtp, verifyOtpForEmail } = await import("./otpStore.js");
const { sendPasswordResetOtpEmail } = await import("./mailer.js");
const { resourceRouter } = await import("../resources.js");

let sentEmails = [];
const mockMailer = async ({ to, name, otp, expiresMinutes }) => {
    sentEmails.push({ to, name, otp, expiresMinutes });
    return { mode: "mock", messageId: `mock-${sentEmails.length}` };
};

const app = express();
app.use(express.json());
app.use("/auth", createAuthRouter({ sendOtpEmail: mockMailer }));
app.use("/", resourceRouter);

const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;

async function postJson(endpoint, body) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const json = await res.json();
    return { status: res.status, json };
}

beforeEach(async () => {
    sentEmails = [];
    const passwordHash = await bcrypt.hash("oldpass123", 10);
    db.data = {
        users: [
            {
                id: "u-1",
                email: "student@example.com",
                name: "Sinh Viên Test",
                passwordHash,
                role: "user",
                createdAt: new Date().toISOString(),
            },
        ],
        passwordResetOtps: [],
        products: [],
    };
    await db.write();
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("POST /auth/forgot-password: kiểm tra email hợp lệ & tồn tại trong hệ thống", async () => {
    const invalid = await postJson("/auth/forgot-password", { email: "not-an-email" });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.success, false);

    const notFound = await postJson("/auth/forgot-password", { email: "unknown@example.com" });
    assert.equal(notFound.status, 404);
    assert.equal(notFound.json.success, false);
    assert.equal(sentEmails.length, 0);
});

test("Quên mật khẩu đầy đủ: gửi OTP 6 số (5 phút), vô hiệu hóa OTP cũ, xác thực & đổi mật khẩu mới", async () => {
    // Bước 1A: Gửi OTP lần 1
    const first = await postJson("/auth/forgot-password", { email: "STUDENT@example.com" });
    assert.equal(first.status, 200);
    assert.equal(first.json.success, true);
    assert.equal(first.json.data.expiresInSeconds, 300);
    assert.equal(sentEmails.length, 1);
    const otp1 = sentEmails[0].otp;
    assert.match(otp1, /^\d{6}$/);
    assert.equal(sentEmails[0].expiresMinutes, 5);

    // Bước 1B: Gửi lại OTP lần 2 -> phải vô hiệu hóa OTP lần 1
    const second = await postJson("/auth/forgot-password", { email: "student@example.com" });
    assert.equal(second.status, 200);
    assert.equal(sentEmails.length, 2);
    const otp2 = sentEmails[1].otp;
    assert.match(otp2, /^\d{6}$/);

    // OTP lần 1 không còn hiệu lực
    const useOldOtp = await postJson("/auth/reset-password", {
        email: "student@example.com",
        otp: otp1,
        newPassword: "newpassword123",
    });
    assert.equal(useOldOtp.status, 400);
    assert.equal(useOldOtp.json.success, false);

    // Kiểm tra OTP lần 2 hợp lệ qua /auth/verify-otp (chưa consume)
    const verifyRes = await postJson("/auth/verify-otp", {
        email: "student@example.com",
        otp: otp2,
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.json.success, true);

    // Sai OTP bị từ chối
    const wrongOtp = await postJson("/auth/reset-password", {
        email: "student@example.com",
        otp: otp2 === "000000" ? "111111" : "000000",
        newPassword: "newpassword123",
    });
    assert.equal(wrongOtp.status, 400);

    // Bước 2: Đổi mật khẩu thành công bằng OTP lần 2
    const resetRes = await postJson("/auth/reset-password", {
        email: "student@example.com",
        otp: otp2,
        newPassword: "newpassword123",
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.json.success, true);

    // OTP đã dùng không thể dùng lại
    const reuseRes = await postJson("/auth/reset-password", {
        email: "student@example.com",
        otp: otp2,
        newPassword: "anotherpass123",
    });
    assert.equal(reuseRes.status, 400);

    // Mật khẩu cũ không còn đăng nhập được, mật khẩu mới đăng nhập thành công
    const oldLogin = await postJson("/auth/login", {
        email: "student@example.com",
        password: "oldpass123",
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await postJson("/auth/login", {
        email: "student@example.com",
        password: "newpassword123",
    });
    assert.equal(newLogin.status, 200);
    assert.ok(newLogin.json.data.token);
});

test("otpStore: từ chối OTP đã hết hạn", async () => {
    const { otpCode } = await createPasswordResetOtp("student@example.com", -1000);
    const result = await verifyOtpForEmail("student@example.com", otpCode, { consume: true });
    assert.equal(result.valid, false);
    assert.equal(result.status, 400);
});

test("mailer: sendPasswordResetOtpEmail gọi Nodemailer transporter với đầy đủ nội dung OTP", async () => {
    let capturedMail = null;
    const fakeTransporter = {
        async sendMail(mailOptions) {
            capturedMail = mailOptions;
            return { messageId: "test-msg-id" };
        },
    };

    const result = await sendPasswordResetOtpEmail({
        to: "student@example.com",
        name: "Sinh Viên Test",
        otp: "654321",
        expiresMinutes: 5,
        transporterOverride: fakeTransporter,
    });

    assert.equal(result.messageId, "test-msg-id");
    assert.equal(capturedMail.to, "student@example.com");
    assert.ok(capturedMail.text.includes("654321"));
    assert.ok(capturedMail.html.includes("654321"));
});

test("resourceRouter: không public collection passwordResetOtps", async () => {
    const res = await fetch(`${baseUrl}/passwordResetOtps`);
    assert.equal(res.status, 404);
});
