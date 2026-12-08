import { randomBytes, randomUUID } from "node:crypto";
import { db } from "../db.js";
import { getSepayConfig } from "./sepay.js";
import { incrementPromotionUsage, validatePromotionForOrder } from "../promotions/promoStore.js";

export const ORDER_STATUSES = ["pending", "paid", "processing", "shipping", "completed", "cancelled"];
export const PAID_ORDER_STATUSES = new Set(["paid", "processing", "shipping", "completed"]);
export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
    pending: ["paid", "cancelled"],
    paid: ["processing", "cancelled"],
    processing: ["shipping", "cancelled"],
    shipping: ["completed"],
    completed: [],
    cancelled: [],
});

export function getAllowedNextStatuses(currentStatus) {
    const key = String(currentStatus || "").trim().toLowerCase();
    return ALLOWED_STATUS_TRANSITIONS[key] || [];
}

const getOrders = () => db.data.orders || [];
const getProducts = () => db.data.products || [];

function formatDatePart(date = new Date()) {
    const yy = String(date.getFullYear()).slice(-2);
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yy}${mm}${dd}`;
}

export function generateOrderCode(prefix = getSepayConfig().orderPrefix) {
    const cleanPrefix = String(prefix || "ORD").trim().toUpperCase() || "ORD";
    const existingCodes = new Set(getOrders().map((o) => String(o.code || "").toUpperCase()));

    for (let i = 0; i < 10; i += 1) {
        const suffix = randomBytes(3).toString("hex").toUpperCase();
        const candidate = `${cleanPrefix}${formatDatePart()}${suffix}`;
        if (!existingCodes.has(candidate)) {
            return candidate;
        }
    }

    return `${cleanPrefix}${Date.now().toString(36).toUpperCase()}`;
}

export function normalizeOrderItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
        return { valid: false, error: "Giỏ hàng trống, không thể tạo đơn hàng" };
    }

    const productsById = new Map(getProducts().map((p) => [String(p.id), p]));
    const normalizedItems = [];

    for (const raw of rawItems) {
        if (!raw || !raw.id) {
            return { valid: false, error: "Sản phẩm trong giỏ hàng không hợp lệ" };
        }

        const quantity = Math.floor(Number(raw.quantity));
        if (!Number.isFinite(quantity) || quantity <= 0) {
            return { valid: false, error: "Số lượng sản phẩm phải lớn hơn 0" };
        }

        const dbProduct = productsById.get(String(raw.id));
        const unitPrice = dbProduct ? Number(dbProduct.gia) : Number(raw.gia);
        const name = dbProduct ? String(dbProduct.ten) : String(raw.ten || raw.id);
        const image = dbProduct ? String(dbProduct.hinh_anh || "") : String(raw.hinh_anh || "");

        if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
            return { valid: false, error: `Giá sản phẩm "${name}" không hợp lệ` };
        }

        normalizedItems.push({
            id: String(raw.id),
            ten: name,
            gia: unitPrice,
            hinh_anh: image,
            quantity,
            subtotal: unitPrice * quantity,
        });
    }

    const totalAmount = normalizedItems.reduce((sum, item) => sum + item.subtotal, 0);
    if (totalAmount <= 0) {
        return { valid: false, error: "Tổng tiền đơn hàng phải lớn hơn 0" };
    }

    return { valid: true, items: normalizedItems, totalAmount };
}

export async function createOrder({
    userId = null,
    customerName = "",
    customerEmail = "",
    items: rawItems,
    promoCode = "",
}) {
    const check = normalizeOrderItems(rawItems);
    if (!check.valid) {
        return { ok: false, error: check.error };
    }

    const cleanPromoCode = String(promoCode || "").trim().toUpperCase();
    let subtotalAmount = check.totalAmount;
    let discountAmount = 0;
    let totalAmount = check.totalAmount;
    let appliedPromoCode = null;

    if (cleanPromoCode) {
        const promoCheck = validatePromotionForOrder(cleanPromoCode, subtotalAmount);
        if (!promoCheck.ok) {
            return { ok: false, error: promoCheck.error };
        }
        appliedPromoCode = promoCheck.promotion.code;
        discountAmount = promoCheck.discountAmount;
        totalAmount = promoCheck.finalAmount;
    }

    const now = new Date().toISOString();
    const order = {
        id: randomUUID(),
        code: generateOrderCode(),
        userId,
        customerName: String(customerName || "").trim(),
        customerEmail: String(customerEmail || "").trim(),
        items: check.items,
        subtotalAmount,
        promoCode: appliedPromoCode,
        discountAmount,
        totalAmount,
        status: "pending",
        paymentMethod: "sepay_vietqr",
        paidAmount: 0,
        transactionId: null,
        referenceCode: null,
        gateway: null,
        transferContent: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
    };

    db.data = { ...db.data, orders: [...getOrders(), order] };
    await db.write();

    if (appliedPromoCode) {
        await incrementPromotionUsage(appliedPromoCode);
    }

    return { ok: true, order };
}

export function findOrderByCode(code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) return null;
    return getOrders().find((o) => String(o.code || "").toUpperCase() === normalized) || null;
}

export function listOrders({ status = "", search = "", userId = "" } = {}) {
    const normalizedStatus = String(status || "").trim().toLowerCase();
    const keyword = String(search || "").trim().toLowerCase();
    const normalizedUserId = String(userId || "").trim();

    return [...getOrders()]
        .filter((order) => {
            if (normalizedUserId && String(order.userId || "") !== normalizedUserId) {
                return false;
            }
            if (normalizedStatus && String(order.status || "").toLowerCase() !== normalizedStatus) {
                return false;
            }
            if (keyword) {
                const haystack = [order.code, order.customerName, order.customerEmail]
                    .map((v) => String(v || "").toLowerCase())
                    .join(" ");
                if (!haystack.includes(keyword)) return false;
            }
            return true;
        })
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
}

export async function updateOrderStatus(codeOrId, nextStatus, { note, cancelReason } = {}) {
    const normalizedStatus = String(nextStatus || "").trim().toLowerCase();
    if (!ORDER_STATUSES.includes(normalizedStatus)) {
        return { ok: false, statusCode: 400, error: "Trạng thái đơn hàng không hợp lệ", order: null };
    }

    const target = String(codeOrId || "").trim();
    const targetUpper = target.toUpperCase();
    const orders = getOrders();
    const existing = orders.find(
        (order) => String(order.code || "").toUpperCase() === targetUpper || String(order.id || "") === target,
    );

    if (!existing) {
        return { ok: false, statusCode: 404, error: "Không tìm thấy đơn hàng", order: null };
    }

    const currentStatus = String(existing.status || "pending").trim().toLowerCase();
    const allowedNext = getAllowedNextStatuses(currentStatus);

    if (allowedNext.length === 0) {
        return {
            ok: false,
            statusCode: 400,
            error: "Đơn hàng đã ở trạng thái cuối, không thể thay đổi thêm",
            order: null,
        };
    }

    if (!allowedNext.includes(normalizedStatus)) {
        return {
            ok: false,
            statusCode: 400,
            error: "Chỉ được chuyển trạng thái 1 chiều theo đúng trình tự từng bước",
            order: null,
        };
    }

    const cleanCancelReason = String(cancelReason || "").trim();
    if (normalizedStatus === "cancelled" && !cleanCancelReason) {
        return {
            ok: false,
            statusCode: 400,
            error: "Vui lòng nhập lý do hủy đơn hàng",
            order: null,
        };
    }

    const now = new Date().toISOString();
    const shouldMarkPaid = PAID_ORDER_STATUSES.has(normalizedStatus);
    let updatedOrder = null;

    const nextOrders = orders.map((order) => {
        if (order.id !== existing.id) return order;

        updatedOrder = {
            ...order,
            status: normalizedStatus,
            paidAt: shouldMarkPaid ? order.paidAt || now : order.paidAt,
            paidAmount: shouldMarkPaid ? order.paidAmount || order.totalAmount : order.paidAmount,
            cancelReason: normalizedStatus === "cancelled" ? cleanCancelReason : order.cancelReason || "",
            cancelledAt: normalizedStatus === "cancelled" ? order.cancelledAt || now : order.cancelledAt || null,
            statusNote: typeof note === "string" ? note.trim() : order.statusNote || "",
            updatedAt: now,
        };
        return updatedOrder;
    });

    db.data = { ...db.data, orders: nextOrders };
    await db.write();
    return { ok: true, statusCode: 200, error: null, order: updatedOrder };
}

export async function markOrderAsPaid(
    code,
    { paidAmount = 0, transactionId = null, referenceCode = null, gateway = null, transferContent = null } = {},
) {
    const normalized = String(code || "").trim().toUpperCase();
    const orders = getOrders();
    let updatedOrder = null;
    let alreadyPaid = false;

    const nextOrders = orders.map((order) => {
        if (String(order.code || "").toUpperCase() !== normalized) return order;
        if (order.status === "paid") {
            alreadyPaid = true;
            updatedOrder = order;
            return order;
        }

        const now = new Date().toISOString();
        updatedOrder = {
            ...order,
            status: "paid",
            paidAmount: Number(paidAmount) || order.totalAmount,
            transactionId: transactionId ? String(transactionId) : order.transactionId,
            referenceCode: referenceCode || order.referenceCode,
            gateway: gateway || order.gateway,
            transferContent: transferContent || order.transferContent,
            paidAt: now,
            updatedAt: now,
        };
        return updatedOrder;
    });

    if (!updatedOrder) {
        return { found: false, alreadyPaid: false, order: null };
    }

    if (!alreadyPaid) {
        db.data = { ...db.data, orders: nextOrders };
        await db.write();
    }

    return { found: true, alreadyPaid, order: updatedOrder };
}

export async function cancelOrderByUser(codeOrId, userId, { isAdmin = false, reason = "" } = {}) {
    const target = String(codeOrId || "").trim();
    const targetUpper = target.toUpperCase();
    const existing = getOrders().find(
        (o) => String(o.code || "").toUpperCase() === targetUpper || String(o.id || "") === target,
    );

    if (!existing) {
        return { ok: false, statusCode: 404, error: "Không tìm thấy đơn hàng", order: null };
    }

    if (!isAdmin && String(existing.userId || "") !== String(userId || "")) {
        return { ok: false, statusCode: 403, error: "Bạn không có quyền hủy đơn hàng này", order: null };
    }

    if (existing.status !== "pending") {
        return {
            ok: false,
            statusCode: 400,
            error: "Chỉ có thể hủy đơn hàng đang ở trạng thái Chờ thanh toán",
            order: null,
        };
    }

    const now = new Date().toISOString();
    const cleanReason = String(reason || "").trim();
    if (!cleanReason) {
        return {
            ok: false,
            statusCode: 400,
            error: "Vui lòng nhập lý do hủy đơn hàng",
            order: null,
        };
    }
    const nextOrders = getOrders().map((o) => {
        if (o.id !== existing.id) return o;
        return {
            ...o,
            status: "cancelled",
            cancelReason: cleanReason,
            cancelledAt: now,
            updatedAt: now,
        };
    });

    db.data = { ...db.data, orders: nextOrders };
    await db.write();
    const updatedOrder = nextOrders.find((o) => o.id === existing.id);
    return { ok: true, statusCode: 200, error: null, order: updatedOrder };
}

export function prepareBuyAgainItems(order) {
    const productsById = new Map(getProducts().map((p) => [String(p.id), p]));
    const readyItems = [];
    const warnings = [];

    for (const item of order?.items || []) {
        const dbProduct = productsById.get(String(item.id));
        if (dbProduct) {
            const stock = Number(dbProduct.ton_kho ?? 0);
            if (stock <= 0) {
                warnings.push(`Sản phẩm "${dbProduct.ten}" hiện đã hết hàng`);
                continue;
            }
            const qty = Math.min(stock, Math.max(1, Number(item.quantity) || 1));
            readyItems.push({
                id: dbProduct.id,
                ten: dbProduct.ten,
                gia: Number(dbProduct.gia || 0),
                hinh_anh: dbProduct.hinh_anh || "",
                ton_kho: stock,
                quantity: qty,
            });
        } else {
            readyItems.push({
                id: item.id,
                ten: item.ten,
                gia: Number(item.gia || 0),
                hinh_anh: item.hinh_anh || "",
                ton_kho: 99,
                quantity: Math.max(1, Number(item.quantity) || 1),
            });
        }
    }

    return { readyItems, warnings };
}
