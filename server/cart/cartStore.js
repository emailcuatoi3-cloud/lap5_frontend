import { db } from "../db.js";

const getCarts = () => db.data.carts || [];
const getProducts = () => db.data.products || [];

export function sanitizeCartItems(rawItems) {
    if (!Array.isArray(rawItems)) return [];

    const productsById = new Map(getProducts().map((p) => [String(p.id), p]));
    const mergedById = new Map();

    for (const raw of rawItems) {
        if (!raw || raw.id === undefined || raw.id === null || raw.id === "") continue;

        const id = String(raw.id);
        const qty = Math.floor(Number(raw.quantity));
        if (!Number.isFinite(qty) || qty <= 0) continue;

        const dbProduct = productsById.get(id);
        const stock = dbProduct ? Number(dbProduct.ton_kho ?? qty) : Number(raw.ton_kho ?? qty);
        const clampedQty = stock > 0 ? Math.min(qty, stock) : qty;
        if (clampedQty <= 0) continue;

        const item = {
            id: raw.id,
            ten: dbProduct ? String(dbProduct.ten) : String(raw.ten || id),
            danh_muc: dbProduct ? String(dbProduct.danh_muc || "") : String(raw.danh_muc || ""),
            gia: dbProduct ? Number(dbProduct.gia || 0) : Math.max(0, Number(raw.gia || 0)),
            hinh_anh: dbProduct ? String(dbProduct.hinh_anh || "") : String(raw.hinh_anh || ""),
            ton_kho: Math.max(0, stock),
            quantity: clampedQty,
        };

        const existing = mergedById.get(id);
        if (existing) {
            const sumQty = existing.quantity + item.quantity;
            existing.quantity = existing.ton_kho > 0 ? Math.min(sumQty, existing.ton_kho) : sumQty;
        } else {
            mergedById.set(id, item);
        }
    }

    return [...mergedById.values()];
}

export function getCartByUserId(userId) {
    const uid = String(userId || "").trim();
    if (!uid) return [];
    const record = getCarts().find((c) => String(c.userId || "") === uid);
    return record ? sanitizeCartItems(record.items) : [];
}

export async function saveCartForUser(userId, rawItems) {
    const uid = String(userId || "").trim();
    if (!uid) return [];

    const items = sanitizeCartItems(rawItems);
    const now = new Date().toISOString();
    const carts = getCarts();
    const exists = carts.some((c) => String(c.userId || "") === uid);

    const nextCarts = exists
        ? carts.map((c) => (String(c.userId || "") === uid ? { ...c, items, updatedAt: now } : c))
        : [...carts, { userId: uid, items, updatedAt: now }];

    db.data = { ...db.data, carts: nextCarts };
    await db.write();
    return items;
}
