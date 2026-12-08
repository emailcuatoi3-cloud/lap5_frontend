import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lab5-admin-stats-test-"));
const tempDbPath = path.join(tempDir, "db.json");
fs.writeFileSync(
    tempDbPath,
    JSON.stringify({ users: [], passwordResetOtps: [], orders: [], products: [], reviews: [] }, null, 2),
);

process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";

const { db } = await import("../db.js");
const { createToken } = await import("../auth/jwt.js");
const { createAdminRouter } = await import("./routes.js");

const app = express();
app.use(express.json());
app.use("/api/admin", createAdminRouter());

const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;

const adminToken = createToken({ sub: "admin-1", email: "admin@example.com", role: "admin" });
const userToken = createToken({ sub: "user-1", email: "user@example.com", role: "user" });

async function requestJson(endpoint, { method = "GET", token = "", body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, json };
}

beforeEach(async () => {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const nineDaysAgo = new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000).toISOString();
    const fortyDaysAgo = new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000).toISOString();

    db.data = {
        users: [
            { id: "admin-1", email: "admin@example.com", name: "Admin", role: "admin", createdAt: fortyDaysAgo },
            { id: "user-1", email: "user1@example.com", name: "Khách 1", role: "user", createdAt: oneDayAgo },
            { id: "user-2", email: "user2@example.com", name: "Khách 2", role: "user", createdAt: fortyDaysAgo },
        ],
        passwordResetOtps: [],
        products: [
            { id: "SP001", ten: "Điện Thoại X1", gia: 10000000, ton_kho: 10, hinh_anh: "" },
            { id: "SP002", ten: "Tai Nghe Pro", gia: 500000, ton_kho: 50, hinh_anh: "" },
        ],
        orders: [
            {
                id: "o1",
                code: "ORD001",
                userId: "user-1",
                customerName: "Khách 1",
                customerEmail: "user1@example.com",
                items: [
                    { id: "SP001", ten: "Điện Thoại X1", gia: 10000000, quantity: 1, subtotal: 10000000 },
                    { id: "SP002", ten: "Tai Nghe Pro", gia: 500000, quantity: 2, subtotal: 1000000 },
                ],
                subtotalAmount: 11000000,
                promoCode: "SALE10",
                discountAmount: 500000,
                totalAmount: 10500000,
                paidAmount: 10500000,
                status: "paid",
                paidAt: oneDayAgo,
                createdAt: oneDayAgo,
            },
            {
                id: "o2",
                code: "ORD002",
                userId: "user-2",
                customerName: "Khách 2",
                customerEmail: "user2@example.com",
                items: [{ id: "SP002", ten: "Tai Nghe Pro", gia: 500000, quantity: 1, subtotal: 500000 }],
                totalAmount: 500000,
                paidAmount: 0,
                status: "pending",
                paidAt: null,
                createdAt: twoDaysAgo,
            },
            {
                id: "o-prev",
                code: "ORD004",
                userId: "user-2",
                customerName: "Khách 2",
                customerEmail: "user2@example.com",
                items: [{ id: "SP002", ten: "Tai Nghe Pro", gia: 500000, quantity: 4, subtotal: 2000000 }],
                totalAmount: 2000000,
                paidAmount: 2000000,
                status: "completed",
                paidAt: nineDaysAgo,
                createdAt: nineDaysAgo,
            },
            {
                id: "o-cancel",
                code: "ORD005",
                userId: "user-2",
                customerName: "Khách 2",
                customerEmail: "user2@example.com",
                items: [{ id: "SP002", ten: "Tai Nghe Pro", gia: 500000, quantity: 1, subtotal: 500000 }],
                totalAmount: 500000,
                paidAmount: 0,
                status: "cancelled",
                cancelReason: "Đổi ý không mua nữa",
                paidAt: null,
                createdAt: oneDayAgo,
            },
            {
                id: "o3",
                code: "ORD003",
                userId: "user-2",
                customerName: "Khách 2",
                customerEmail: "user2@example.com",
                items: [{ id: "SP002", ten: "Tai Nghe Pro", gia: 500000, quantity: 3, subtotal: 1500000 }],
                totalAmount: 1500000,
                paidAmount: 1500000,
                status: "paid",
                paidAt: fortyDaysAgo,
                createdAt: fortyDaysAgo,
            },
        ],
        reviews: [
            { id: "r1", productId: "SP001", author: "Khách 1", rating: 5, comment: "Sản phẩm rất tốt và đẹp", createdAt: oneDayAgo },
            { id: "r2", productId: "SP002", author: "Khách 2", rating: 3, comment: "Chất lượng ổn trong tầm giá", createdAt: twoDaysAgo },
        ],
    };
    await db.write();
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test("GET /api/admin/stats: chặn người chưa đăng nhập (401) và user thường (403)", async () => {
    const noAuth = await requestJson("/api/admin/stats");
    assert.equal(noAuth.status, 401);

    const notAdmin = await requestJson("/api/admin/stats", { token: userToken });
    assert.equal(notAdmin.status, 403);
});

test("GET /api/admin/stats: hỗ trợ preset 7d kèm đối chiếu kỳ trước, khung giờ, thanh toán, top khách, hủy đơn & nhận định", async () => {
    const res7d = await requestJson("/api/admin/stats?preset=7d", { token: adminToken });
    assert.equal(res7d.status, 200);
    assert.equal(res7d.json.success, true);

    const data = res7d.json.data;
    assert.equal(data.range.preset, "7d");
    assert.ok(data.range.from && data.range.to && data.range.prevFrom && data.range.prevTo);

    // Kỳ hiện tại (7d): o1 paid (10.5M), o2 pending, o-cancel cancelled
    assert.equal(data.kpis.totalRevenue, 10500000);
    // Kỳ trước (8..14 ngày trước): o-prev completed (2M)
    assert.equal(data.kpis.prevRevenue, 2000000);
    assert.equal(data.kpis.totalOrders, 3);
    assert.equal(data.kpis.paidOrders, 1);
    assert.equal(data.kpis.pendingOrders, 1);
    assert.equal(data.kpis.cancelledOrders, 1);
    assert.equal(data.kpis.prevOrders, 1);
    assert.equal(data.kpis.newCustomers, 1);
    assert.equal(data.kpis.returningCustomers, 1);

    assert.equal(data.revenueSeries.length, 7);
    assert.ok(data.revenueSeries.some((pt) => pt.prevRevenue === 2000000));
    assert.ok(Array.isArray(data.peakHours) && data.peakHours.length > 0);
    assert.equal(data.payments.paidTotal, 10500000);
    assert.equal(data.payments.pendingTotal, 500000);
    assert.equal(data.payments.discountTotal, 500000);
    assert.equal(data.payments.promoOrdersCount, 1);
    assert.equal(data.cancellations.total, 1);
    assert.equal(data.cancellations.reasons[0].reason, "Đổi ý không mua nữa");
    assert.ok(data.topCustomers.length >= 1);
    assert.equal(data.topCustomers[0].name, "Khách 1");
    assert.ok(Array.isArray(data.insights) && data.insights.length > 0);
});

test("GET /api/admin/stats: hỗ trợ preset custom (from/to), lọc productId và validate khoảng ngày không hợp lệ", async () => {
    const badRange = await requestJson("/api/admin/stats?preset=custom&from=2026-12-10&to=2026-12-01", {
        token: adminToken,
    });
    assert.equal(badRange.status, 400);

    const tooLong = await requestJson("/api/admin/stats?preset=custom&from=2024-01-01&to=2026-12-01", {
        token: adminToken,
    });
    assert.equal(tooLong.status, 400);

    const filteredByProduct = await requestJson("/api/admin/stats?preset=all&productId=SP001", {
        token: adminToken,
    });
    assert.equal(filteredByProduct.status, 200);
    assert.equal(filteredByProduct.json.data.kpis.totalOrders, 1);
    assert.equal(filteredByProduct.json.data.topProducts[0].id, "SP001");
});

test("PATCH /api/admin/orders/:code/status cho phép admin cập nhật trạng thái đơn hàng", async () => {
    const patchRes = await requestJson("/api/admin/orders/ORD002/status", {
        method: "PATCH",
        token: adminToken,
        body: { status: "paid" },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.data.status, "paid");

    const statsAfter = await requestJson("/api/admin/stats?preset=7d", { token: adminToken });
    assert.equal(statsAfter.json.data.kpis.totalRevenue, 11000000);
    assert.equal(statsAfter.json.data.kpis.paidOrders, 2);
});
