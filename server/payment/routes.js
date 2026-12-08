import { Router } from "express";
import { requireAuth } from "../auth/middleware.js";
import { findUserById } from "../auth/userStore.js";
import { createOrder, findOrderByCode, listOrdersByUser, markOrderAsPaid, updateOrderStatus } from "./orderStore.js";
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
    return {
        id: order.id,
        code: order.code,
        status: order.status,
        confirmed: order.status === "paid",
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        paidAt: order.paidAt,
        transactionId: order.transactionId,
        referenceCode: order.referenceCode,
        gateway: order.gateway,
        customerName: order.customerName,
        items: order.items,
        createdAt: order.createdAt,
        qrUrl: buildSepayQrUrl({ amount: order.totalAmount, orderCode: order.code, config }),
        bankInfo: getPublicBankInfo(config),
        ...extra,
    };
}

export function createPaymentRouter({ fetchImpl } = {}) {
    const router = Router();
    const inFlightFallbackChecks = new Map();

    // GET /api/orders -> Lấy danh sách đơn hàng của người dùng hiện tại
    router.get("/orders", requireAuth, async (req, res, next) => {
        try {
            const config = getSepayConfig();
            const orders = listOrdersByUser(req.user.sub).map((order) =>
                buildOrderStatusPayload(order, config, { source: "database" })
            );
            return ok(res, orders);
        } catch (err) {
            return next(err);
        }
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

            if (order.status === "paid") {
                return ok(res, buildOrderStatusPayload(order, config, { source: "database" }));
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
                    source: order.status === "paid" ? "sepay_fallback" : "pending",
                    fallbackChecked,
                    fallbackError,
                }),
            );
        } catch (err) {
            return next(err);
        }
    });

    // PATCH /api/orders/:code/status -> Cập nhật trạng thái đơn hàng qua API
    router.patch("/orders/:code/status", requireAuth, async (req, res, next) => {
        try {
            const config = getSepayConfig();
            const orderCode = String(req.params.code || "").trim().toUpperCase();
            const { status, paidAmount, transactionId, referenceCode, gateway, transferContent } = req.body || {};

            const result = await updateOrderStatus(orderCode, status, {
                paidAmount,
                transactionId,
                referenceCode,
                gateway,
                transferContent,
            });

            if (result.invalidStatus) {
                return fail(res, 400, "Trạng thái đơn hàng không hợp lệ (pending, paid, cancelled, failed)");
            }
            if (!result.found) {
                return fail(res, 404, "Không tìm thấy đơn hàng");
            }

            return ok(res, buildOrderStatusPayload(result.order, config, { source: "api_update" }));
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
