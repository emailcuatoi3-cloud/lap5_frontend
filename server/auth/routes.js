import { Router } from "express";
import bcrypt from "bcryptjs";
import { createToken, verifyToken } from "./jwt.js";
import { requireAuth } from "./middleware.js";
import {
    createUser,
    findUserByEmail,
    findUserById,
    toPublicUser,
    updateUserPassword,
} from "./userStore.js";
import {
    OTP_EXPIRES_MS,
    createPasswordResetOtp,
    invalidateOtpById,
    verifyOtpForEmail,
} from "./otpStore.js";
import { sendPasswordResetOtpEmail } from "./mailer.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_RE = /^\d{6}$/;
const MIN_PASSWORD_LENGTH = 6;
const BCRYPT_ROUNDS = 10;

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

function validateEmailInput(email) {
    if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) return "Email không hợp lệ";
    return null;
}

function validatePasswordInput(password, label = "Mật khẩu") {
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
        return `${label} phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự`;
    }
    return null;
}

function validateCredentials({ email, password } = {}) {
    return validateEmailInput(email) || validatePasswordInput(password);
}

function issueToken(user) {
    return createToken({ sub: user.id, email: user.email, role: user.role });
}

function setAuthCookie(res, token) {
    res.cookie("auth_token", token, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 24 * 60 * 60 * 1000,
    });
}

export function createAuthRouter({ sendOtpEmail = sendPasswordResetOtpEmail } = {}) {
    const router = Router();

    // POST /auth/register  { email, password, name }
    router.post("/register", async (req, res, next) => {
        try {
            const error = validateCredentials(req.body);
            if (error) return fail(res, 400, error);

            const email = req.body.email.trim().toLowerCase();
            if (await findUserByEmail(email)) return fail(res, 409, "Email đã được đăng ký");

            const passwordHash = await bcrypt.hash(req.body.password, BCRYPT_ROUNDS);
            const user = await createUser({ email, name: String(req.body.name || "").trim(), passwordHash });
            const token = issueToken(user);
            setAuthCookie(res, token);
            return ok(res, { user: toPublicUser(user), token }, 201);
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/login  { email, password }  -> { token, user }
    router.post("/login", async (req, res, next) => {
        try {
            const error = validateCredentials(req.body);
            if (error) return fail(res, 400, error);

            const user = await findUserByEmail(req.body.email.trim().toLowerCase());
            const match = user && (await bcrypt.compare(req.body.password, user.passwordHash));
            if (!match) return fail(res, 401, "Sai email hoặc mật khẩu");

            const token = issueToken(user);
            setAuthCookie(res, token);
            return ok(res, { user: toPublicUser(user), token });
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/social  { provider: "google" | "facebook", accessToken } -> đổi sang JWT backend
    router.post("/social", async (req, res, next) => {
        try {
            const provider = String(req.body?.provider || "").trim().toLowerCase();
            const accessToken = String(req.body?.accessToken || "").trim();
            if (!["google", "facebook"].includes(provider) || !accessToken) {
                return fail(res, 400, "Thiếu provider hoặc accessToken hợp lệ");
            }

            let profile = null;
            if (provider === "google") {
                const resp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
                    headers: { Authorization: `Bearer ${accessToken}` },
                });
                if (!resp.ok) {
                    return fail(res, 401, "Token Google không hợp lệ hoặc đã hết hạn");
                }
                const data = await resp.json();
                profile = {
                    id: data.sub,
                    email: data.email || `google_${data.sub}@social.local`,
                    name: data.name || "Google User",
                };
            } else {
                const url = `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(accessToken)}`;
                const resp = await fetch(url);
                if (!resp.ok) {
                    return fail(res, 401, "Token Facebook không hợp lệ hoặc đã hết hạn");
                }
                const data = await resp.json();
                profile = {
                    id: data.id,
                    email: data.email || `facebook_${data.id}@social.local`,
                    name: data.name || "Facebook User",
                };
            }

            const email = String(profile.email).trim().toLowerCase();
            let user = await findUserByEmail(email);
            if (!user) {
                user = await createUser({
                    email,
                    name: String(profile.name || "").trim(),
                    passwordHash: "",
                });
            }

            const token = issueToken(user);
            setAuthCookie(res, token);
            return ok(res, { user: toPublicUser(user), token });
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/forgot-password  { email }
    // Kiểm tra email tồn tại -> sinh OTP 6 số (5 phút), vô hiệu hóa OTP cũ chưa dùng -> gửi mail Nodemailer
    router.post("/forgot-password", async (req, res, next) => {
        try {
            const emailErr = validateEmailInput(req.body?.email);
            if (emailErr) return fail(res, 400, emailErr);

            const email = req.body.email.trim().toLowerCase();
            const user = await findUserByEmail(email);
            if (!user) return fail(res, 404, "Email không tồn tại trong hệ thống");

            const { otpCode, record } = await createPasswordResetOtp(email);

            try {
                await sendOtpEmail({
                    to: user.email,
                    name: user.name,
                    otp: otpCode,
                    expiresMinutes: Math.floor(OTP_EXPIRES_MS / 60000),
                });
            } catch (mailErr) {
                await invalidateOtpById(record.id);
                console.error("[forgot-password] Gửi email OTP thất bại:", mailErr);
                return fail(res, 500, "Không thể gửi mã OTP tới email. Vui lòng thử lại sau");
            }

            return ok(res, {
                message: "Mã OTP 6 chữ số đã được gửi tới email của bạn",
                email: user.email,
                expiresInSeconds: Math.floor(OTP_EXPIRES_MS / 1000),
                expiresAt: record.expiresAt,
            });
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/verify-otp  { email, otp }
    router.post("/verify-otp", async (req, res, next) => {
        try {
            const emailErr = validateEmailInput(req.body?.email);
            if (emailErr) return fail(res, 400, emailErr);

            const otp = String(req.body?.otp || "").trim();
            if (!OTP_RE.test(otp)) return fail(res, 400, "Mã OTP phải gồm đúng 6 chữ số");

            const email = req.body.email.trim().toLowerCase();
            const user = await findUserByEmail(email);
            if (!user) return fail(res, 404, "Email không tồn tại trong hệ thống");

            const check = await verifyOtpForEmail(email, otp, { consume: false });
            if (!check.valid) return fail(res, check.status, check.error);

            return ok(res, {
                message: "Mã OTP hợp lệ",
                expiresAt: check.record.expiresAt,
            });
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/reset-password  { email, otp, newPassword }
    router.post("/reset-password", async (req, res, next) => {
        try {
            const emailErr = validateEmailInput(req.body?.email);
            if (emailErr) return fail(res, 400, emailErr);

            const otp = String(req.body?.otp || "").trim();
            if (!OTP_RE.test(otp)) return fail(res, 400, "Mã OTP phải gồm đúng 6 chữ số");

            const passErr = validatePasswordInput(req.body?.newPassword, "Mật khẩu mới");
            if (passErr) return fail(res, 400, passErr);

            const email = req.body.email.trim().toLowerCase();
            const user = await findUserByEmail(email);
            if (!user) return fail(res, 404, "Email không tồn tại trong hệ thống");

            const check = await verifyOtpForEmail(email, otp, { consume: true });
            if (!check.valid) return fail(res, check.status, check.error);

            const passwordHash = await bcrypt.hash(req.body.newPassword, BCRYPT_ROUNDS);
            await updateUserPassword(user.id, passwordHash);

            return ok(res, { message: "Đặt lại mật khẩu thành công" });
        } catch (err) {
            return next(err);
        }
    });

    // POST /auth/verify  { token }  -> kiểm tra token có hợp lệ không
    router.post("/verify", (req, res) => {
        const result = verifyToken(req.body?.token);
        if (!result.valid) return fail(res, 401, result.error);
        return ok(res, { payload: result.payload });
    });

    // POST /auth/logout -> xóa HttpOnly cookie
    router.post("/logout", (_req, res) => {
        res.clearCookie("auth_token", { path: "/" });
        return ok(res, { message: "Đã đăng xuất" });
    });

    // GET /auth/me  (Authorization: Bearer <token> hoặc cookie) -> thông tin user hiện tại
    router.get("/me", requireAuth, async (req, res, next) => {
        try {
            const user = await findUserById(req.user.sub);
            if (!user) return fail(res, 404, "Không tìm thấy user");
            return ok(res, { user: toPublicUser(user) });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const authRouter = createAuthRouter();
