import { Router } from "express";
import { requireAuth } from "../auth/middleware.js";
import { findUserById } from "../auth/userStore.js";
import {
    ORDER_STATUSES,
    PAID_ORDER_STATUSES,
    createOrder,
    findOrderByCode,
    listOrders,
    markOrderAsPaid,
    updateOrderStatus,
} from "./orderStore.js";
import {
    buildSepayQrUrl,
    extractOrderCode,
    fetchRecentSepayTransactions,
    findMatchingSepayTransaction,
    getPublicBankInfo,
    getSepayConfig,
    verifyWebhookAuthorization,
} from "./sepay.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

function buildOrderStatusPayload(order, config, extra = {}) {
    const isPaid = PAID_ORDER_STATUSES.has(order.status) || Boolean(order.paidAt && order.status !== "cancelled");
    return {
        id: order.id,
        code: order.code,
        status: order.status,
        confirmed: isPaid,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        paidAt: order.paidAt,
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

    // GET /api/orders -> Danh sách đơn hàng (hỗ trợ lọc ?status=...&q=...&scope=mine)
    router.get("/orders", requireAuth, (req, res) => {
        const config = getSepayConfig();
        const orders = listOrders({
            status: req.query?.status,
            search: req.query?.q,
            userId: req.query?.scope === "mine" ? req.user.sub : "",
        });
        return ok(
            res,
            orders.map((order) => buildOrderStatusPayload(order, config)),
        );
    });

    // POST /api/orders -> Tạo đơn hàng mới từ giỏ hàng để lấy mã đơn ORD... và VietQR động
    router.post("/orders", requireAuth, async (req, res, next) => {
        try {
            const user = await findUserById(req.user.sub);
            const result = await createOrder({
                userId: req.user.sub,
                customerName: user?.name || req.user.email || "",
                customerEmail: user?.email || req.user.email || "",
                items: req.body?.items,
            });

            if (!result.ok) {
                return fail(res, 400, result.error);
            }

            const config = getSepayConfig();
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
            });
            if (!result.ok) {
                return fail(res, result.statusCode, result.error);
            }

            const config = getSepayConfig();
            return ok(res, {
                ...buildOrderStatusPayload(result.order, config),
                allowedStatuses: ORDER_STATUSES,
            });
        } catch (err) {
            return next(err);
        }
    }

    router.patch("/orders/:code/status", requireAuth, handleUpdateOrderStatus);
    router.put("/orders/:code/status", requireAuth, handleUpdateOrderStatus);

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

            if (order.status === "paid") {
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

            await markOrderAsPaid(orderCode, {
                paidAmount: transferAmount,
                transactionId: payload.id ? String(payload.id) : null,
                referenceCode: payload.referenceCode || null,
                gateway: payload.gateway || config.bankCode,
                transferContent: payload.content || null,
            });

            return res.status(200).json({ success: true });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const paymentRouter = createPaymentRouter();
