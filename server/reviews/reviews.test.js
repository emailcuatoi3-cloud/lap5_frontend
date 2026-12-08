import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lab5-reviews-test-"));
const tempDbPath = path.join(tempDir, "db.json");
fs.writeFileSync(
    tempDbPath,
    JSON.stringify({ users: [], passwordResetOtps: [], orders: [], products: [], reviews: [] }, null, 2),
);

process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";

const { db } = await import("../db.js");
const { createReviewRouter } = await import("./routes.js");

const app = express();
app.use(express.json());
app.use("/api", createReviewRouter());

const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;

async function requestJson(endpoint, { method = "GET", body } = {}) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
}

beforeEach(async () => {
    db.data = {
        users: [],
        passwordResetOtps: [],
        orders: [],
        products: [
            { id: "SP001", ten: "Điện Thoại Thông Minh X1", gia: 12500000, ton_kho: 45 },
            { id: "SP002", ten: "Tai Nghe Bluetooth Không Dây Pro", gia: 850000, ton_kho: 120 },
        ],
        reviews: [
            {
                id: "rev-1",
                productId: "SP002",
                productName: "Tai Nghe Bluetooth Không Dây Pro",
                author: "Nguyễn Minh Khoa",
                rating: 5,
                tags: ["Chất âm hay", "Pin trâu"],
                title: "Rất hài lòng",
                comment: "Chống ồn cực kỳ ấn tượng, đeo lâu vẫn êm tai.",
                createdAt: "2026-12-03T08:30:00.000Z",
            },
            {
                id: "rev-2",
                productId: "SP001",
                productName: "Điện Thoại Thông Minh X1",
                author: "Trần Thảo Vy",
                rating: 4,
                tags: ["Thiết kế đẹp"],
                title: "Màn hình sắc nét",
                comment: "Màn hình OLED đẹp, pin dùng cả ngày thoải mái.",
                createdAt: "2026-12-04T10:00:00.000Z",
            },
        ],
    };
    await db.write();
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("GET /api/reviews trả về toàn bộ đánh giá sắp xếp mới nhất trước và hỗ trợ lọc theo productId", async () => {
    const allRes = await requestJson("/api/reviews");
    assert.equal(allRes.status, 200);
    assert.equal(allRes.json.success, true);
    assert.equal(allRes.json.data.length, 2);
    assert.equal(allRes.json.data[0].id, "rev-2");

    const filteredRes = await requestJson("/api/reviews?productId=SP002");
    assert.equal(filteredRes.status, 200);
    assert.equal(filteredRes.json.data.length, 1);
    assert.equal(filteredRes.json.data[0].id, "rev-1");
});

test("POST /api/reviews validate dữ liệu đầu vào (sao, tên, nội dung >= 10 ký tự)", async () => {
    const badRating = await requestJson("/api/reviews", {
        method: "POST",
        body: { author: "An", rating: 6, comment: "Nội dung đủ dài hơn 10 ký tự" },
    });
    assert.equal(badRating.status, 400);
    assert.equal(badRating.json.success, false);

    const shortComment = await requestJson("/api/reviews", {
        method: "POST",
        body: { author: "An", rating: 5, comment: "Ngắn quá" },
    });
    assert.equal(shortComment.status, 400);

    const missingAuthor = await requestJson("/api/reviews", {
        method: "POST",
        body: { author: "   ", rating: 5, comment: "Nội dung đánh giá rất chi tiết" },
    });
    assert.equal(missingAuthor.status, 400);
});

test("POST /api/reviews tạo mới và DELETE /api/reviews/:id xóa đánh giá thành công", async () => {
    const created = await requestJson("/api/reviews", {
        method: "POST",
        body: {
            productId: "SP002",
            author: "Lê Hoàng Nam",
            rating: 5,
            tags: ["Đáng tiền", "Pin trâu"],
            title: "Quá ngon",
            comment: "Sản phẩm đóng gói cẩn thận, chất âm rất ổn trong tầm giá.",
        },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.success, true);
    assert.equal(created.json.data.productName, "Tai Nghe Bluetooth Không Dây Pro");
    assert.ok(created.json.data.id);

    const delRes = await requestJson(`/api/reviews/${created.json.data.id}`, {
        method: "DELETE",
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.json.success, true);

    const delAgain = await requestJson(`/api/reviews/${created.json.data.id}`, {
        method: "DELETE",
    });
    assert.equal(delAgain.status, 404);
});
