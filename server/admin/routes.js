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

    // GET /api/admin/stats?range=7d|30d|1y|all
    router.get("/stats", (req, res, next) => {
        try {
            const range = typeof req.query.range === "string" ? req.query.range : "7d";
            const stats = computeAdminStats({
                orders: db.data.orders || [],
                users: db.data.users || [],
                products: db.data.products || [],
                reviews: db.data.reviews || [],
                range,
            });
            return ok(res, stats);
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
            const { status } = req.body || {};
            const result = await updateOrderStatus(orderCode, status);
            if (result.invalidStatus) {
                return fail(res, 400, "Trạng thái đơn hàng không hợp lệ (pending, paid, cancelled, failed)");
            }
            if (!result.found) {
                return fail(res, 404, "Không tìm thấy đơn hàng");
            }
            return ok(res, result.order);
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const adminRouter = createAdminRouter();
