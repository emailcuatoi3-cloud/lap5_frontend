import { Router } from "express";
import { db } from "../db.js";
import { requireAuth, requireRole } from "../auth/middleware.js";
import { updateOrderStatus } from "../payment/orderStore.js";
import { computeAdminStats } from "./statsService.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

export function createAdminRouter() {
    const router = Router();

    router.use(requireAuth, requireRole("admin"));

    // GET /api/admin/stats?preset=30d|7d|today|month|last_month|year|all|custom&from=...&to=...&productId=...&status=...
    router.get("/stats", (req, res, next) => {
        try {
            const preset = typeof req.query.preset === "string" ? req.query.preset : "";
            const range = typeof req.query.range === "string" ? req.query.range : "";
            const from = typeof req.query.from === "string" ? req.query.from : "";
            const to = typeof req.query.to === "string" ? req.query.to : "";
            const productId = typeof req.query.productId === "string" ? req.query.productId : "";
            const status = typeof req.query.status === "string" ? req.query.status : "all";

            const result = computeAdminStats({
                orders: db.data.orders || [],
                users: db.data.users || [],
                products: db.data.products || [],
                reviews: db.data.reviews || [],
                preset,
                range,
                from,
                to,
                productId,
                status,
            });
            if (!result.ok) {
                return fail(res, 400, result.error);
            }
            return ok(res, result.data);
        } catch (err) {
            return next(err);
        }
    });

    // GET /api/admin/orders
    router.get("/orders", (_req, res, next) => {
        try {
            const orders = [...(db.data.orders || [])].sort(
                (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
            );
            return ok(res, orders);
        } catch (err) {
            return next(err);
        }
    });

    // PATCH /api/admin/orders/:code/status
    router.patch("/orders/:code/status", async (req, res, next) => {
        try {
            const orderCode = String(req.params.code || "").trim().toUpperCase();
            const { status, note } = req.body || {};
            const result = await updateOrderStatus(orderCode, status, { note });
            if (!result.ok) {
                return fail(res, result.statusCode || 400, result.error || "Không thể cập nhật trạng thái đơn hàng");
            }
            return ok(res, result.order);
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const adminRouter = createAdminRouter();
