import { randomUUID } from "node:crypto";
import { db } from "../db.js";

const getPromotions = () => db.data.promotions || [];

export function listPromotions() {
    return [...getPromotions()].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
    );
}

export function findPromotionById(id) {
    const target = String(id || "").trim();
    return getPromotions().find((p) => String(p.id) === target) || null;
}

export function findPromotionByCode(code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) return null;
    return getPromotions().find((p) => String(p.code || "").toUpperCase() === normalized) || null;
}

function validatePromotionPayload(payload, { excludeId = null } = {}) {
    const code = String(payload?.code || "").trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
        return { valid: false, error: "Mã khuyến mãi phải gồm 3–24 ký tự chữ, số, '-' hoặc '_'" };
    }

    const existing = findPromotionByCode(code);
    if (existing && String(existing.id) !== String(excludeId || "")) {
        return { valid: false, error: `Mã khuyến mãi "${code}" đã tồn tại` };
    }

    const name = String(payload?.name || "").trim();
    if (!name) {
        return { valid: false, error: "Tên chương trình khuyến mãi không được để trống" };
    }

    const discountType = String(payload?.discountType || "percent").trim().toLowerCase();
    if (!["percent", "fixed"].includes(discountType)) {
        return { valid: false, error: "Loại giảm giá phải là 'percent' hoặc 'fixed'" };
    }

    const discountValue = Number(payload?.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
        return { valid: false, error: "Giá trị giảm giá phải lớn hơn 0" };
    }
    if (discountType === "percent" && discountValue > 100) {
        return { valid: false, error: "Phần trăm giảm giá không được vượt quá 100%" };
    }

    const maxDiscount = payload?.maxDiscount ? Number(payload.maxDiscount) : 0;
    if (!Number.isFinite(maxDiscount) || maxDiscount < 0) {
        return { valid: false, error: "Giảm tối đa không hợp lệ" };
    }

    const minOrderAmount = payload?.minOrderAmount ? Number(payload.minOrderAmount) : 0;
    if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
        return { valid: false, error: "Đơn tối thiểu không hợp lệ" };
    }

    const usageLimit =
        payload?.usageLimit === "" || payload?.usageLimit === null || payload?.usageLimit === undefined
            ? null
            : Math.floor(Number(payload.usageLimit));
    if (usageLimit !== null && (!Number.isFinite(usageLimit) || usageLimit <= 0)) {
        return { valid: false, error: "Giới hạn lượt sử dụng phải lớn hơn 0" };
    }

    const startDate = payload?.startDate ? String(payload.startDate).trim() : "";
    const endDate = payload?.endDate ? String(payload.endDate).trim() : "";
    if (startDate && Number.isNaN(new Date(startDate).getTime())) {
        return { valid: false, error: "Ngày bắt đầu không hợp lệ" };
    }
    if (endDate && Number.isNaN(new Date(endDate).getTime())) {
        return { valid: false, error: "Ngày kết thúc không hợp lệ" };
    }
    if (startDate && endDate && new Date(startDate).getTime() > new Date(endDate).getTime()) {
        return { valid: false, error: "Ngày kết thúc phải sau ngày bắt đầu" };
    }

    return {
        valid: true,
        data: {
            code,
            name,
            description: String(payload?.description || "").trim(),
            discountType,
            discountValue,
            maxDiscount,
            minOrderAmount,
            startDate,
            endDate,
            usageLimit,
            active: payload?.active === undefined ? true : Boolean(payload.active),
        },
    };
}

export async function createPromotion(payload) {
    const check = validatePromotionPayload(payload);
    if (!check.valid) return { ok: false, statusCode: 400, error: check.error };

    const now = new Date().toISOString();
    const promo = {
        id: randomUUID(),
        ...check.data,
        usedCount: 0,
        createdAt: now,
        updatedAt: now,
    };

    db.data = { ...db.data, promotions: [...getPromotions(), promo] };
    await db.write();
    return { ok: true, statusCode: 201, promotion: promo };
}

export async function updatePromotion(id, payload) {
    const existing = findPromotionById(id);
    if (!existing) {
        return { ok: false, statusCode: 404, error: "Không tìm thấy mã khuyến mãi" };
    }

    const check = validatePromotionPayload({ ...existing, ...payload }, { excludeId: id });
    if (!check.valid) return { ok: false, statusCode: 400, error: check.error };

    const updated = {
        ...existing,
        ...check.data,
        updatedAt: new Date().toISOString(),
    };

    db.data = {
        ...db.data,
        promotions: getPromotions().map((p) => (String(p.id) === String(id) ? updated : p)),
    };
    await db.write();
    return { ok: true, statusCode: 200, promotion: updated };
}

export async function deletePromotion(id) {
    const existing = findPromotionById(id);
    if (!existing) {
        return { ok: false, statusCode: 404, error: "Không tìm thấy mã khuyến mãi" };
    }

    db.data = {
        ...db.data,
        promotions: getPromotions().filter((p) => String(p.id) !== String(id)),
    };
    await db.write();
    return { ok: true, statusCode: 200, promotion: existing };
}

export function validatePromotionForOrder(code, orderAmount, { now = new Date() } = {}) {
    const promo = findPromotionByCode(code);
    if (!promo) {
        return { ok: false, error: "Mã khuyến mãi không tồn tại" };
    }
    if (!promo.active) {
        return { ok: false, error: "Mã khuyến mãi đang tạm ngưng hoạt động" };
    }

    const nowMs = now.getTime();
    if (promo.startDate && nowMs < new Date(promo.startDate).getTime()) {
        return { ok: false, error: "Mã khuyến mãi chưa đến thời gian áp dụng" };
    }
    if (promo.endDate) {
        const end = new Date(promo.endDate);
        if (/^\d{4}-\d{2}-\d{2}$/.test(promo.endDate)) {
            end.setHours(23, 59, 59, 999);
        }
        if (nowMs > end.getTime()) {
            return { ok: false, error: "Mã khuyến mãi đã hết hạn" };
        }
    }

    if (promo.usageLimit !== null && Number(promo.usedCount || 0) >= Number(promo.usageLimit)) {
        return { ok: false, error: "Mã khuyến mãi đã hết lượt sử dụng" };
    }

    const subtotal = Math.max(0, Number(orderAmount) || 0);
    if (subtotal < Number(promo.minOrderAmount || 0)) {
        return {
            ok: false,
            error: `Đơn hàng tối thiểu ${Number(promo.minOrderAmount).toLocaleString("vi-VN")} ₫ mới áp dụng được mã này`,
        };
    }

    let discountAmount = 0;
    if (promo.discountType === "percent") {
        discountAmount = Math.round((subtotal * Number(promo.discountValue)) / 100);
        if (Number(promo.maxDiscount) > 0) {
            discountAmount = Math.min(discountAmount, Number(promo.maxDiscount));
        }
    } else {
        discountAmount = Math.round(Number(promo.discountValue));
    }

    discountAmount = Math.max(0, Math.min(subtotal, discountAmount));
    const finalAmount = Math.max(0, subtotal - discountAmount);

    return {
        ok: true,
        promotion: promo,
        discountAmount,
        finalAmount,
    };
}

export async function incrementPromotionUsage(code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) return;

    const now = new Date().toISOString();
    const nextPromotions = getPromotions().map((p) => {
        if (String(p.code || "").toUpperCase() !== normalized) return p;
        return {
            ...p,
            usedCount: Number(p.usedCount || 0) + 1,
            updatedAt: now,
        };
    });

    db.data = { ...db.data, promotions: nextPromotions };
    await db.write();
}

