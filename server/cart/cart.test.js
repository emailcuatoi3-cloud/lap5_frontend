import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lap5-cart-test-"));
const tempDbPath = path.join(tempDir, "db.json");
fs.writeFileSync(
    tempDbPath,
    JSON.stringify({ users: [], passwordResetOtps: [], orders: [], carts: [], products: [] }, null, 2),
);

process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";

const { db } = await import("../db.js");
const { createToken } = await import("../auth/jwt.js");
const { createCartRouter } = await import("./routes.js");
const { resourceRouter } = await import("../resources.js");

const app = express();
app.use(express.json());
app.use("/api", createCartRouter());
app.use("/", resourceRouter);

const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const tokenUserA = createToken({ sub: "user-a", email: "a@example.com", role: "user" });
const tokenUserB = createToken({ sub: "user-b", email: "b@example.com", role: "user" });

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

beforeEach(async () => {
    db.data = {
        users: [],
        passwordResetOtps: [],
        orders: [],
        carts: [],
        products: [
            {
                id: "SP001",
                ten: "Sản phẩm A",
                danh_muc: "Điện tử",
                gia: 120000,
                ton_kho: 10,
                hinh_anh: "https://example.com/a.png",
            },
        ],
    };
    await db.write();
});

test("GET / PUT /api/cart: yêu cầu đăng nhập (401 khi thiếu token)", async () => {
    const resGet = await fetch(`${baseUrl}/api/cart`);
    assert.equal(resGet.status, 401);

    const resPut = await fetch(`${baseUrl}/api/cart`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: [] }),
    });
    assert.equal(resPut.status, 401);
});

test("PUT & GET /api/cart: lưu và đồng bộ giỏ hàng riêng theo từng user", async () => {
    const putResA = await fetch(`${baseUrl}/api/cart`, {
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenUserA}`,
        },
        body: JSON.stringify({
            items: [{ id: "SP001", quantity: 3 }],
        }),
    });
    const putJsonA = await putResA.json();
    assert.equal(putResA.status, 200);
    assert.equal(putJsonA.data.items.length, 1);
    assert.equal(putJsonA.data.items[0].ten, "Sản phẩm A");
    assert.equal(putJsonA.data.items[0].gia, 120000);
    assert.equal(putJsonA.data.items[0].quantity, 3);

    // User A đăng nhập trên thiết bị khác -> nhận lại đúng giỏ hàng
    const getResA = await fetch(`${baseUrl}/api/cart`, {
        headers: { Authorization: `Bearer ${tokenUserA}` },
    });
    const getJsonA = await getResA.json();
    assert.equal(getResA.status, 200);
    assert.equal(getJsonA.data.items.length, 1);
    assert.equal(getJsonA.data.items[0].quantity, 3);

    // User B vẫn có giỏ hàng trống riêng biệt
    const getResB = await fetch(`${baseUrl}/api/cart`, {
        headers: { Authorization: `Bearer ${tokenUserB}` },
    });
    const getJsonB = await getResB.json();
    assert.equal(getResB.status, 200);
    assert.deepEqual(getJsonB.data.items, []);
});

test("resourceRouter: không public collection carts", async () => {
    const res = await fetch(`${baseUrl}/carts`);
    assert.equal(res.status, 404);
});
