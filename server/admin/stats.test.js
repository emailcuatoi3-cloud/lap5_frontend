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
                totalAmount: 11000000,
                paidAmount: 11000000,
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

test("GET /api/admin/stats: trả về đầy đủ KPI, biểu đồ doanh thu, top sản phẩm, thống kê đánh giá theo khoảng thời gian", async () => {
    const res7d = await requestJson("/api/admin/stats?range=7d", { token: adminToken });
    assert.equal(res7d.status, 200);
    assert.equal(res7d.json.success, true);

    const data = res7d.json.data;
    assert.equal(data.kpis.totalRevenue, 11000000);
    assert.equal(data.kpis.allTimeRevenue, 12500000);
    assert.equal(data.kpis.totalOrders, 2);
    assert.equal(data.kpis.paidOrders, 1);
    assert.equal(data.kpis.pendingOrders, 1);
    assert.equal(data.kpis.conversionRate, 50);
    assert.equal(data.kpis.totalCustomers, 2);
    assert.equal(data.kpis.newCustomers, 1);
    assert.equal(data.kpis.lowStockProducts, 1);
    assert.equal(data.kpis.totalReviews, 2);
    assert.equal(data.kpis.averageRating, 4);

    assert.equal(data.revenueSeries.length, 7);
    assert.equal(data.topProducts[0].id, "SP001");
    assert.equal(data.topProducts[0].revenue, 10000000);
    assert.equal(data.recentOrders.length, 3);
    assert.equal(data.ratingBreakdown.length, 5);

    const resAll = await requestJson("/api/admin/stats?range=all", { token: adminToken });
    assert.equal(resAll.status, 200);
    assert.equal(resAll.json.data.kpis.totalRevenue, 12500000);
    assert.equal(resAll.json.data.kpis.totalOrders, 3);
});

test("PATCH /api/admin/orders/:code/status cho phép admin cập nhật trạng thái đơn hàng", async () => {
    const patchRes = await requestJson("/api/admin/orders/ORD002/status", {
        method: "PATCH",
        token: adminToken,
        body: { status: "paid" },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.data.status, "paid");

    const statsAfter = await requestJson("/api/admin/stats?range=7d", { token: adminToken });
    assert.equal(statsAfter.json.data.kpis.totalRevenue, 11500000);
    assert.equal(statsAfter.json.data.kpis.paidOrders, 2);
});
