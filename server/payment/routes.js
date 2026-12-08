import { Router } from "express";
import { requireAuth, requireRole } from "../auth/middleware.js";
import { findUserById } from "../auth/userStore.js";
import { getCartByUserId, saveCartForUser } from "../cart/cartStore.js";
import {
    ORDER_STATUSES,
    PAID_ORDER_STATUSES,
    cancelOrderByUser,
    createOrder,
    findOrderByCode,
    getAllowedNextStatuses,
    listOrders,
    markOrderAsPaid,
    prepareBuyAgainItems,
    updateOrderStatus,
} from "./orderStore.js";
import {
    buildSepayQrUrl,
    extractOrderCode,
    fetchRecentSepayTransactions,
    findMatchingSepayTransaction,
    getPublicBankInfo,
    getSepayConfig,
    normalizeBankAccount,
    verifyWebhookAuthorization,
} from "./sepay.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

function buildOrderStatusPayload(order, config, extra = {}) {
    const isPaid = PAID_ORDER_STATUSES.has(order.status) || Boolean(order.paidAt && order.status !== "cancelled");
    return {
        id: order.id,
        code: order.code,
        userId: order.userId || null,
        status: order.status,
        confirmed: isPaid,
        subtotalAmount: order.subtotalAmount ?? order.totalAmount,
        promoCode: order.promoCode || null,
        discountAmount: order.discountAmount || 0,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        paidAt: order.paidAt,
        cancelledAt: order.cancelledAt || null,
        cancelReason: order.cancelReason || "",
        transactionId: order.transactionId,
        referenceCode: order.referenceCode,
        gateway: order.gateway,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        statusNote: order.statusNote || "",
        items: order.items,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        qrUrl: buildSepayQrUrl({ amount: order.totalAmount, orderCode: order.code, config }),
        bankInfo: getPublicBankInfo(config),
        ...extra,
    };
}

export function createPaymentRouter({ fetchImpl } = {}) {
    const router = Router();
    const inFlightFallbackChecks = new Map();
    const sseClients = new Set();

    function broadcastOrderUpdate(order, config = getSepayConfig()) {
        if (!order) return;
        const payload = buildOrderStatusPayload(order, config);
        const frame = `event: order_updated\ndata: ${JSON.stringify(payload)}\n\n`;
        for (const client of sseClients) {
            const canSee =
                client.isAdmin ||
                (order.userId && String(client.userId) === String(order.userId));
            if (!canSee) continue;
            try {
                client.res.write(frame);
            } catch {
                sseClients.delete(client);
            }
        }
    }

    // GET /api/orders/events -> SSE real-time cập nhật trạng thái đơn hàng
    router.get("/orders/events", requireAuth, (req, res) => {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();

        const client = {
            res,
            userId: req.user.sub,
            isAdmin: req.user.role === "admin",
        };
        sseClients.add(client);
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

        const heartbeat = setInterval(() => {
            try {
                res.write(": ping\n\n");
            } catch {
                clearInterval(heartbeat);
                sseClients.delete(client);
            }
        }, 25000);
        heartbeat.unref?.();

        req.on("close", () => {
            clearInterval(heartbeat);
            sseClients.delete(client);
        });
    });

    // GET /api/orders -> Admin xem tất cả (hoặc ?scope=mine), User chỉ xem đơn của chính mình
    router.get("/orders", requireAuth, (req, res) => {
        const config = getSepayConfig();
        const isAdmin = req.user.role === "admin";
        const scopedUserId = !isAdmin || req.query?.scope === "mine" ? req.user.sub : "";
        const orders = listOrders({
            status: req.query?.status,
            search: req.query?.q,
            userId: scopedUserId,
        });
        return ok(
            res,
            orders.map((order) => buildOrderStatusPayload(order, config)),
        );
    });

    // GET /api/orders/:code -> Chi tiết 1 đơn hàng (Admin hoặc chính chủ đơn hàng)
    router.get("/orders/:code", requireAuth, (req, res) => {
        const config = getSepayConfig();
        const order = findOrderByCode(req.params.code);
        if (!order) {
            return fail(res, 404, "Không tìm thấy đơn hàng");
        }
        const isAdmin = req.user.role === "admin";
        if (!isAdmin && String(order.userId || "") !== String(req.user.sub || "")) {
            return fail(res, 403, "Bạn không có quyền xem đơn hàng này");
        }
        return ok(res, buildOrderStatusPayload(order, config));
    });

    // POST /api/orders -> Tạo đơn hàng mới từ giỏ hàng (hỗ trợ promoCode)
    router.post("/orders", requireAuth, async (req, res, next) => {
        try {
            const user = await findUserById(req.user.sub);
            const result = await createOrder({
                userId: req.user.sub,
                customerName: user?.name || req.user.email || "",
                customerEmail: user?.email || req.user.email || "",
                items: req.body?.items,
                promoCode: req.body?.promoCode || "",
            });

            if (!result.ok) {
                return fail(res, 400, result.error);
            }

            const config = getSepayConfig();
            broadcastOrderUpdate(result.order, config);
            return ok(res, buildOrderStatusPayload(result.order, config), 201);
        } catch (err) {
            return next(err);
        }
    });

    // GET /api/orders/:code/status -> Kiểm tra trạng thái đơn hàng, có fallback gọi SePay transactions/list
    router.get("/orders/:code/status", async (req, res, next) => {
        try {
            const config = getSepayConfig();
            const orderCode = String(req.params.code || "").trim().toUpperCase();
            let order = findOrderByCode(orderCode);
            if (!order) {
                return fail(res, 404, "Không tìm thấy đơn hàng");
            }

            if (PAID_ORDER_STATUSES.has(order.status)) {
                return ok(res, buildOrderStatusPayload(order, config, { source: "database" }));
            }

            if (order.status === "cancelled") {
                return ok(res, buildOrderStatusPayload(order, config, { source: "database", confirmed: false }));
            }

            let fallbackChecked = false;
            let fallbackError = null;
            if (config.apiToken) {
                let pendingPromise = inFlightFallbackChecks.get(orderCode);
                if (!pendingPromise) {
                    pendingPromise = (async () => {
                        const txResult = await fetchRecentSepayTransactions({
                            apiToken: config.apiToken,
                            limit: 5,
                            fetchImpl,
                        });
                        if (!txResult.ok) {
                            return { checked: false, matched: null, error: txResult.error || "Không thể kết nối SePay API" };
                        }

                        const matched = findMatchingSepayTransaction(txResult.transactions, {
                            orderCode,
                            requiredAmount: order.totalAmount,
                            orderPrefix: config.orderPrefix,
                            accountNumber: config.accountNumber,
                            bankCode: config.bankCode,
                        });
                        if (!matched) return { checked: true, matched: null, error: null };

                        const updateResult = await markOrderAsPaid(orderCode, {
                            paidAmount: matched.amount,
                            transactionId: matched.transactionId,
                            referenceCode: matched.referenceCode,
                            gateway: matched.gateway,
                            transferContent: matched.transferContent,
                        });
                        return { checked: true, matched, order: updateResult.order, error: null };
                    })().finally(() => {
                        inFlightFallbackChecks.delete(orderCode);
                    });
                    inFlightFallbackChecks.set(orderCode, pendingPromise);
                }

                try {
                    const fallbackResult = await pendingPromise;
                    fallbackChecked = fallbackResult.checked;
                    fallbackError = fallbackResult.error || null;
                    if (fallbackResult.order) {
                        order = fallbackResult.order;
                        broadcastOrderUpdate(order, config);
                    } else {
                        order = findOrderByCode(orderCode) || order;
                    }
                } catch (fallbackErr) {
                    fallbackError = fallbackErr.message;
                    console.error("[sepay-fallback] Lỗi kiểm tra giao dịch dự phòng:", fallbackErr.message);
                }
            }

            return ok(
                res,
                buildOrderStatusPayload(order, config, {
                    source: PAID_ORDER_STATUSES.has(order.status) ? "sepay_fallback" : order.status,
                    fallbackChecked,
                    fallbackError,
                }),
            );
        } catch (err) {
            return next(err);
        }
    });

    // PATCH & PUT /api/orders/:code/status -> Cập nhật trạng thái đơn hàng thủ công từ trang quản lý
    async function handleUpdateOrderStatus(req, res, next) {
        try {
            const result = await updateOrderStatus(req.params.code, req.body?.status, {
                note: req.body?.note,
                cancelReason: req.body?.cancelReason ?? req.body?.reason,
            });
            if (!result.ok) {
                return fail(res, result.statusCode, result.error);
            }

            const config = getSepayConfig();
            broadcastOrderUpdate(result.order, config);
            return ok(res, {
                ...buildOrderStatusPayload(result.order, config),
                allowedStatuses: ORDER_STATUSES,
                allowedNextStatuses: getAllowedNextStatuses(result.order.status),
            });
        } catch (err) {
            return next(err);
        }
    }

    // PATCH & PUT /api/orders/:code/status -> Chỉ Admin được đổi trạng thái đơn hàng
    router.patch("/orders/:code/status", requireAuth, requireRole("admin"), handleUpdateOrderStatus);
    router.put("/orders/:code/status", requireAuth, requireRole("admin"), handleUpdateOrderStatus);

    // POST /api/orders/:code/cancel -> User hủy đơn hàng khi đang pending
    router.post("/orders/:code/cancel", requireAuth, async (req, res, next) => {
        try {
            const result = await cancelOrderByUser(req.params.code, req.user.sub, {
                isAdmin: req.user.role === "admin",
                reason: req.body?.reason,
            });
            if (!result.ok) {
                return fail(res, result.statusCode, result.error);
            }
            const config = getSepayConfig();
            broadcastOrderUpdate(result.order, config);
            return ok(res, buildOrderStatusPayload(result.order, config));
        } catch (err) {
            return next(err);
        }
    });

    // POST /api/orders/:code/buy-again -> Đưa sản phẩm từ đơn cũ vào giỏ hàng của User
    router.post("/orders/:code/buy-again", requireAuth, async (req, res, next) => {
        try {
            const order = findOrderByCode(req.params.code);
            if (!order) {
                return fail(res, 404, "Không tìm thấy đơn hàng");
            }
            const isAdmin = req.user.role === "admin";
            if (!isAdmin && String(order.userId || "") !== String(req.user.sub || "")) {
                return fail(res, 403, "Bạn không có quyền mua lại đơn hàng này");
            }

            const { readyItems, warnings } = prepareBuyAgainItems(order);
            if (readyItems.length === 0) {
                return fail(res, 400, warnings[0] || "Không có sản phẩm khả dụng để mua lại");
            }

            const existingCart = getCartByUserId(req.user.sub);
            const merged = [...existingCart];
            for (const nextItem of readyItems) {
                const idx = merged.findIndex((c) => String(c.id) === String(nextItem.id));
                if (idx !== -1) {
                    const maxStock = Number(nextItem.ton_kho || 99);
                    merged[idx] = {
                        ...merged[idx],
                        ...nextItem,
                        quantity: Math.min(maxStock, Number(merged[idx].quantity || 0) + nextItem.quantity),
                    };
                } else {
                    merged.push(nextItem);
                }
            }

            const savedItems = await saveCartForUser(req.user.sub, merged);
            return ok(res, {
                items: savedItems,
                addedCount: readyItems.length,
                warnings,
            });
        } catch (err) {
            return next(err);
        }
    });

    // POST /api/payment/sepay-webhook -> Nhận webhook từ SePay khi có giao dịch chuyển khoản vào
    router.post("/payment/sepay-webhook", async (req, res, next) => {
        try {
            const config = getSepayConfig();
            if (!verifyWebhookAuthorization(req.headers.authorization, config.webhookKey)) {
                return fail(res, 401, "Xác thực SePay webhook thất bại");
            }

            const payload = req.body || {};
            if (payload.transferType !== "in") {
                return res.status(200).json({
                    success: true,
                    ignored: true,
                    reason: "Chỉ xử lý giao dịch tiền vào (transferType === 'in')",
                });
            }

            const expectedAcc = normalizeBankAccount(config.accountNumber);
            const webhookAcc = normalizeBankAccount(payload.accountNumber ?? payload.account_number);
            if (expectedAcc && webhookAcc && webhookAcc !== expectedAcc) {
                return res.status(200).json({
                    success: true,
                    ignored: true,
                    reason: "Giao dịch không thuộc số tài khoản ngân hàng cấu hình trong .env",
                });
            }

            const orderCode = extractOrderCode(payload.content, config.orderPrefix);
            if (!orderCode) {
                return res.status(200).json({
                    success: true,
                    ignored: true,
                    reason: `Không tìm thấy mã đơn tiền tố ${config.orderPrefix} trong nội dung chuyển khoản`,
                });
            }

            const order = findOrderByCode(orderCode);
            if (!order) {
                return fail(res, 404, `Không tìm thấy đơn hàng ${orderCode}`);
            }

            if (PAID_ORDER_STATUSES.has(order.status)) {
                return res.status(200).json({ success: true, alreadyPaid: true });
            }

            const transferAmount = Number(payload.transferAmount);
            if (!Number.isFinite(transferAmount) || transferAmount < Number(order.totalAmount)) {
                return fail(
                    res,
                    400,
                    `Số tiền chuyển khoản (${transferAmount || 0}) nhỏ hơn số tiền cần thanh toán (${order.totalAmount})`,
                );
            }

            const paidResult = await markOrderAsPaid(orderCode, {
                paidAmount: transferAmount,
                transactionId: payload.id ? String(payload.id) : null,
                referenceCode: payload.referenceCode || null,
                gateway: payload.gateway || config.bankCode,
                transferContent: payload.content || null,
            });

            if (paidResult.order) {
                broadcastOrderUpdate(paidResult.order, config);
            }

            return res.status(200).json({ success: true });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const paymentRouter = createPaymentRouter();
