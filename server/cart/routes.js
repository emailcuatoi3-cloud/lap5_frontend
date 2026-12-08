import { Router } from "express";
import { requireAuth } from "../auth/middleware.js";
import { getCartByUserId, saveCartForUser } from "./cartStore.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

export function createCartRouter() {
    const router = Router();

    // GET /api/cart -> Lấy giỏ hàng đã lưu theo user hiện tại
    router.get("/cart", requireAuth, (req, res) => {
        const items = getCartByUserId(req.user.sub);
        return ok(res, { items });
    });

    // PUT /api/cart -> Đồng bộ toàn bộ giỏ hàng của user lên server
    router.put("/cart", requireAuth, async (req, res, next) => {
        try {
            if (!Array.isArray(req.body?.items)) {
                return fail(res, 400, "Trường items phải là một mảng");
            }
            const items = await saveCartForUser(req.user.sub, req.body.items);
            return ok(res, { items });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const cartRouter = createCartRouter();
