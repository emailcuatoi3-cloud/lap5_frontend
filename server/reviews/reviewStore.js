import { randomUUID } from "node:crypto";
import { db } from "../db.js";

const getReviews = () => db.data.reviews || [];
const getProducts = () => db.data.products || [];

const MIN_COMMENT_LENGTH = 10;

export function listReviews({ productId = "" } = {}) {
    const normalizedProductId = String(productId || "").trim();
    const list = normalizedProductId
        ? getReviews().filter((item) => String(item.productId || "") === normalizedProductId)
        : getReviews();

    return [...list].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
    });
}

export async function createReview(input = {}) {
    const author = String(input.author || "").trim();
    const rating = Number(input.rating);
    const title = String(input.title || "").trim();
    const comment = String(input.comment || "").trim();
    const productId = String(input.productId || "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return { ok: false, error: "Vui lòng chọn số sao đánh giá từ 1 đến 5." };
    }
    if (!author) {
        return { ok: false, error: "Vui lòng nhập họ và tên hiển thị của bạn." };
    }
    if (comment.length < MIN_COMMENT_LENGTH) {
        return { ok: false, error: `Nội dung nhận xét phải có ít nhất ${MIN_COMMENT_LENGTH} ký tự.` };
    }

    const tags = Array.isArray(input.tags)
        ? [...new Set(input.tags.map((t) => String(t || "").trim()).filter(Boolean))]
        : [];

    const matchedProduct = productId
        ? getProducts().find((p) => String(p.id) === productId)
        : null;
    const productName =
        String(input.productName || "").trim() ||
        (matchedProduct ? String(matchedProduct.ten || "") : "");

    const created = {
        id: randomUUID(),
        productId: productId || null,
        productName,
        author,
        rating,
        tags,
        title,
        comment,
        createdAt: new Date().toISOString(),
    };

    db.data = { ...db.data, reviews: [created, ...getReviews()] };
    await db.write();
    return { ok: true, review: created };
}

export async function deleteReviewById(id) {
    const targetId = String(id || "").trim();
    if (!targetId) return { found: false, deleted: null };

    const reviews = getReviews();
    const target = reviews.find((item) => String(item.id) === targetId);
    if (!target) return { found: false, deleted: null };

    db.data = {
        ...db.data,
        reviews: reviews.filter((item) => String(item.id) !== targetId),
    };
    await db.write();
    return { found: true, deleted: target };
}
