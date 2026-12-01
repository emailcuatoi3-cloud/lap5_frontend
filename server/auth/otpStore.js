import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "../db.js";

export const OTP_LENGTH = 6;
export const OTP_EXPIRES_MS = 5 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 5;
const OTP_RETENTION_MS = 24 * 60 * 60 * 1000;

const getOtps = () => db.data.passwordResetOtps || [];

function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
}

export function generateOtpCode() {
    return String(randomInt(0, 1_000_000)).padStart(OTP_LENGTH, "0");
}

function hashOtp(email, code) {
    return createHash("sha256").update(`${normalizeEmail(email)}:${String(code).trim()}`).digest("hex");
}

function matchesOtpHash(email, inputCode, expectedHash) {
    const candidate = Buffer.from(hashOtp(email, inputCode), "hex");
    const expected = Buffer.from(String(expectedHash || ""), "hex");
    if (candidate.length !== expected.length) return false;
    return timingSafeEqual(candidate, expected);
}

/**
 * Tạo mã OTP 6 chữ số mới (hiệu lực 5 phút) và tự động vô hiệu hóa
 * mọi OTP cũ chưa sử dụng của cùng email đó.
 */
export async function createPasswordResetOtp(email, ttlMs = OTP_EXPIRES_MS) {
    const normalizedEmail = normalizeEmail(email);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cutoffMs = nowMs - OTP_RETENTION_MS;

    const existing = getOtps()
        .filter((item) => new Date(item.createdAt).getTime() >= cutoffMs)
        .map((item) => {
            if (item.email === normalizedEmail && !item.used && !item.invalidatedAt) {
                return { ...item, invalidatedAt: nowIso };
            }
            return item;
        });

    const otpCode = generateOtpCode();
    const record = {
        id: randomUUID(),
        email: normalizedEmail,
        otpHash: hashOtp(normalizedEmail, otpCode),
        expiresAt: new Date(nowMs + ttlMs).toISOString(),
        used: false,
        usedAt: null,
        invalidatedAt: null,
        attempts: 0,
        createdAt: nowIso,
    };

    db.data = { ...db.data, passwordResetOtps: [...existing, record] };
    await db.write();

    return { otpCode, record };
}

/** Vô hiệu hóa một bản ghi OTP (ví dụ khi gửi email SMTP thất bại). */
export async function invalidateOtpById(otpId) {
    const nowIso = new Date().toISOString();
    const nextOtps = getOtps().map((item) =>
        item.id === otpId && !item.invalidatedAt ? { ...item, invalidatedAt: nowIso } : item
    );
    db.data = { ...db.data, passwordResetOtps: nextOtps };
    await db.write();
}

/**
 * Kiểm tra tính hợp lệ của OTP (chưa dùng, chưa vô hiệu hóa, chưa hết hạn, chưa quá 5 lần sai).
 * Nếu `consume = true` và OTP đúng, đánh dấu OTP đã sử dụng.
 */
export async function verifyOtpForEmail(email, otpInput, { consume = false } = {}) {
    const normalizedEmail = normalizeEmail(email);
    const otps = getOtps();

    const activeIndex = otps.findLastIndex(
        (item) => item.email === normalizedEmail && !item.used && !item.invalidatedAt
    );

    if (activeIndex === -1) {
        return {
            valid: false,
            status: 400,
            error: "Chưa có mã OTP hợp lệ hoặc mã OTP đã hết hiệu lực. Vui lòng gửi lại mã mới",
        };
    }

    const active = otps[activeIndex];
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (nowMs > new Date(active.expiresAt).getTime()) {
        const nextOtps = [...otps];
        nextOtps[activeIndex] = { ...active, invalidatedAt: nowIso };
        db.data = { ...db.data, passwordResetOtps: nextOtps };
        await db.write();
        return {
            valid: false,
            status: 400,
            error: "Mã OTP đã hết hạn (quá 5 phút). Vui lòng gửi lại mã mới",
        };
    }

    if ((active.attempts || 0) >= MAX_OTP_ATTEMPTS) {
        const nextOtps = [...otps];
        nextOtps[activeIndex] = { ...active, invalidatedAt: nowIso };
        db.data = { ...db.data, passwordResetOtps: nextOtps };
        await db.write();
        return {
            valid: false,
            status: 429,
            error: "Bạn đã nhập sai OTP quá số lần cho phép. Vui lòng yêu cầu mã OTP mới",
        };
    }

    if (!matchesOtpHash(normalizedEmail, otpInput, active.otpHash)) {
        const nextAttempts = (active.attempts || 0) + 1;
        const exhausted = nextAttempts >= MAX_OTP_ATTEMPTS;
        const nextOtps = [...otps];
        nextOtps[activeIndex] = {
            ...active,
            attempts: nextAttempts,
            invalidatedAt: exhausted ? nowIso : null,
        };
        db.data = { ...db.data, passwordResetOtps: nextOtps };
        await db.write();

        return {
            valid: false,
            status: exhausted ? 429 : 400,
            error: exhausted
                ? "Bạn đã nhập sai OTP quá 5 lần. Mã OTP đã bị vô hiệu hóa, vui lòng gửi lại mã mới"
                : `Mã OTP không chính xác (còn ${MAX_OTP_ATTEMPTS - nextAttempts} lần thử)`,
        };
    }

    if (consume) {
        const nextOtps = [...otps];
        nextOtps[activeIndex] = { ...active, used: true, usedAt: nowIso };
        db.data = { ...db.data, passwordResetOtps: nextOtps };
        await db.write();
        return { valid: true, record: nextOtps[activeIndex] };
    }

    return { valid: true, record: active };
}
