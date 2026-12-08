import { Router } from "express";
import { requireAuth, requireRole } from "../auth/middleware.js";
import {
    createPromotion,
    deletePromotion,
    listPromotions,
    updatePromotion,
    validatePromotionForOrder,
} from "./promoStore.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

export function createPromotionRouter() {
    const router = Router();

    // GET /api/promotions -> Danh sách tất cả mã khuyến mãi (Admin)
    router.get("/promotions", requireAuth, requireRole("admin"), (_req, res) => {
        return ok(res, listPromotions());
    });

    // GET /api/promotions/available -> Danh sách mã đang hoạt động & còn hạn cho User xem
    router.get("/promotions/available", requireAuth, (_req, res) => {
        const now = Date.now();
        const available = listPromotions().filter((p) => {
            if (!p.active) return false;
            if (p.startDate && now < new Date(p.startDate).getTime()) return false;
            if (p.endDate) {
                const end = new Date(p.endDate);
                if (/^\d{4}-\d{2}-\d{2}$/.test(p.endDate)) end.setHours(23, 59, 59, 999);
                if (now > end.getTime()) return false;
            }
            if (p.usageLimit !== null && Number(p.usedCount || 0) >= Number(p.usageLimit)) return false;
            return true;
        });
        return ok(res, available);
    });

    // POST /api/promotions -> Tạo mã khuyến mãi mới (Admin)
    router.post("/promotions", requireAuth, requireRole("admin"), async (req, res, next) => {
        try {
            const result = await createPromotion(req.body);
            if (!result.ok) return fail(res, result.statusCode, result.error);
            return ok(res, result.promotion, 201);
        } catch (err) {
            return next(err);
        }
    });

    // PUT /api/promotions/:id -> Cập nhật mã khuyến mãi (Admin)
    router.put("/promotions/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
        try {
            const result = await updatePromotion(req.params.id, req.body);
            if (!result.ok) return fail(res, result.statusCode, result.error);
            return ok(res, result.promotion);
        } catch (err) {
            return next(err);
        }
    });

    // DELETE /api/promotions/:id -> Xóa mã khuyến mãi (Admin)
    router.delete("/promotions/:id", requireAuth, requireRole("admin"), async (req, res, next) => {
        try {
            const result = await deletePromotion(req.params.id);
            if (!result.ok) return fail(res, result.statusCode, result.error);
            return ok(res, result.promotion);
        } catch (err) {
            return next(err);
        }
    });

    // POST /api/promotions/apply -> Kiểm tra và tính giảm giá cho giỏ hàng (User)
    router.post("/promotions/apply", requireAuth, (req, res) => {
        const code = String(req.body?.code || "").trim();
        const amount = Number(req.body?.amount);
        if (!code) {
            return fail(res, 400, "Vui lòng nhập mã khuyến mãi");
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            return fail(res, 400, "Tổng tiền đơn hàng không hợp lệ");
        }

        const result = validatePromotionForOrder(code, amount);
        if (!result.ok) {
            return fail(res, 400, result.error);
        }

        return ok(res, {
            promotion: result.promotion,
            discountAmount: result.discountAmount,
            finalAmount: result.finalAmount,
        });
    });

    return router;
}

export const promotionRouter = createPromotionRouter();

