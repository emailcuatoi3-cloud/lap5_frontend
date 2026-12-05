import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tempDir = mkdtempSync(join(tmpdir(), "lab5-promo-test-"));
process.env.DB_PATH = join(tempDir, "db.json");
process.env.JWT_SECRET = "test-secret-key-at-least-32-characters-long";

const { db } = await import("../db.js");
const { createToken } = await import("../auth/jwt.js");
const { promotionRouter } = await import("./routes.js");
const { paymentRouter } = await import("../payment/routes.js");

const app = express();
app.use(express.json());
app.use("/api", promotionRouter);
app.use("/api", paymentRouter);

let server;
let baseUrl;
const adminToken = createToken({ sub: "admin-1", email: "admin@example.com", role: "admin" });
const userToken = createToken({ sub: "user-1", email: "user@example.com", role: "user" });

test.before(async () => {
    await new Promise((resolve) => {
        server = app.listen(0, () => {
            const { port } = server.address();
            baseUrl = `http://127.0.0.1:${port}`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    rmSync(tempDir, { recursive: true, force: true });
});

test.beforeEach(async () => {
    db.data = {
        users: [
            { id: "admin-1", email: "admin@example.com", name: "Admin", role: "admin" },
            { id: "user-1", email: "user@example.com", name: "User 1", role: "user" },
        ],
        products: [{ id: "SP1", ten: "Sản phẩm 1", gia: 100000, ton_kho: 10 }],
        orders: [],
        carts: [],
        promotions: [],
    };
    await db.write();
});

test("Promotions CRUD chỉ cho Admin và apply kiểm tra hạn/điều kiện cho User", async () => {
    // User thường bị chặn 403 khi tạo khuyến mãi
    const userCreate = await fetch(`${baseUrl}/api/promotions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({
            code: "SALE20",
            name: "Giảm 20%",
            discountType: "percent",
            discountValue: 20,
        }),
    });
    assert.equal(userCreate.status, 403);

    // Admin tạo khuyến mãi hợp lệ
    const adminCreate = await fetch(`${baseUrl}/api/promotions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
            code: "SALE20",
            name: "Giảm 20%",
            discountType: "percent",
            discountValue: 20,
            maxDiscount: 30000,
            minOrderAmount: 50000,
            active: true,
        }),
    });
    assert.equal(adminCreate.status, 201);

    // Không đủ đơn tối thiểu -> 400
    const lowApply = await fetch(`${baseUrl}/api/promotions/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ code: "SALE20", amount: 30000 }),
    });
    assert.equal(lowApply.status, 400);

    // Đủ điều kiện -> giảm tối đa 30.000
    const okApply = await fetch(`${baseUrl}/api/promotions/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({ code: "SALE20", amount: 200000 }),
    });
    const okJson = await okApply.json();
    assert.equal(okApply.status, 200);
    assert.equal(okJson.data.discountAmount, 30000);
    assert.equal(okJson.data.finalAmount, 170000);

    // Tạo đơn với promoCode -> tính finalAmount và tăng usedCount
    const orderRes = await fetch(`${baseUrl}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${userToken}` },
        body: JSON.stringify({
            items: [{ id: "SP1", quantity: 2 }],
            promoCode: "SALE20",
        }),
    });
    const orderJson = await orderRes.json();
    assert.equal(orderRes.status, 201);
    assert.equal(orderJson.data.subtotalAmount, 200000);
    assert.equal(orderJson.data.discountAmount, 30000);
    assert.equal(orderJson.data.totalAmount, 170000);
    assert.equal(db.data.promotions[0].usedCount, 1);
});

