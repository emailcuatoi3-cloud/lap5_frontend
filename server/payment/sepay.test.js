import { after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lap5-sepay-test-"));
const tempDbPath = path.join(tempDir, "db.json");
fs.writeFileSync(tempDbPath, JSON.stringify({ users: [], passwordResetOtps: [], orders: [], products: [] }, null, 2));

process.env.DB_PATH = tempDbPath;
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.SEPAY_BANK_CODE = "MBBank";
process.env.SEPAY_BANK_NAME = "MB Bank";
process.env.SEPAY_BANK_BIN = "970422";
process.env.SEPAY_ACCOUNT_NUMBER = "0898383246";
process.env.SEPAY_ACCOUNT_NAME = "MA MINH HOAN";
process.env.SEPAY_ORDER_PREFIX = "ORD";
process.env.SEPAY_WEBHOOK_KEY = "TEST_WEBHOOK_KEY_123456";
process.env.SEPAY_API_TOKEN = "TEST_API_TOKEN_123456";

const { db } = await import("../db.js");
const { createToken } = await import("../auth/jwt.js");
const { createPaymentRouter } = await import("./routes.js");
const { extractOrderCode, buildSepayQrUrl, getSepayConfig, findMatchingSepayTransaction } = await import("./sepay.js");
const { resourceRouter } = await import("../resources.js");

let mockSepayTransactions = [];
let lastFetchCall = null;

const mockFetch = async (url, options = {}) => {
    lastFetchCall = { url, options };
    return {
        ok: true,
        status: 200,
        async json() {
            return { status: 200, transactions: mockSepayTransactions };
        },
    };
};

const app = express();
app.use(express.json());
app.use("/api", createPaymentRouter({ fetchImpl: mockFetch }));
app.use("/", resourceRouter);

const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
});
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const userToken = createToken({ sub: "u-1", email: "buyer@example.com", role: "user" });
const adminToken = createToken({ sub: "admin-1", email: "admin@example.com", role: "admin" });

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tempDir, { recursive: true, force: true });
});

beforeEach(async () => {
    mockSepayTransactions = [];
    lastFetchCall = null;
    db.data = {
        users: [
            {
                id: "u-1",
                email: "buyer@example.com",
                name: "Người Mua Test",
                passwordHash: "hash",
                role: "user",
                createdAt: new Date().toISOString(),
            },
        ],
        passwordResetOtps: [],
        orders: [],
        products: [
            {
                id: "SP001",
                ten: "Sản phẩm test",
                gia: 50000,
                hinh_anh: "https://example.com/sp1.png",
                ton_kho: 10,
            },
        ],
    };
    await db.write();
});

async function createSampleOrder(quantity = 2) {
    const res = await fetch(`${baseUrl}/api/orders`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
            items: [{ id: "SP001", quantity }],
        }),
    });
    const json = await res.json();
    return { status: res.status, json };
}

test("extractOrderCode: tách chính xác mã ORD và bỏ qua tiền tố BMT của web khác", () => {
    assert.equal(extractOrderCode("ORD261201AABBCC", "ORD"), "ORD261201AABBCC");
    assert.equal(extractOrderCode("MBVCB.12345.ord261201aabbcc.CT tu...", "ORD"), "ORD261201AABBCC");
    assert.equal(
        extractOrderCode("159604853912-ORD2612014C1B8C-CHUYEN TIEN-OQCH000PdOMP-MOMO159604853912MOMO", "ORD"),
        "ORD2612014C1B8C",
    );
    assert.equal(extractOrderCode("Thanh toan BMT261201AABBCC", "ORD"), null);
    assert.equal(extractOrderCode("O5CH7L8598EF-BMT202611304768", "ORD"), null);
    assert.equal(extractOrderCode("MYORD261201AABBCC", "ORD"), null);
});

test("POST /api/orders: tạo đơn với tiền tố ORD và sinh VietQR đúng cấu hình", async () => {
    const { status, json } = await createSampleOrder(2);
    assert.equal(status, 201);
    assert.equal(json.success, true);

    const order = json.data;
    assert.ok(order.code.startsWith("ORD"));
    assert.equal(order.totalAmount, 100000);
    assert.equal(order.status, "pending");
    assert.equal(order.confirmed, false);
    assert.equal(
        order.qrUrl,
        buildSepayQrUrl({ amount: 100000, orderCode: order.code }),
    );
    assert.ok(order.qrUrl.includes("acc=0898383246"));
    assert.ok(order.qrUrl.includes("bank=MBBank"));
    assert.ok(order.qrUrl.includes("amount=100000"));
    assert.ok(order.qrUrl.includes(`des=${order.code}`));
});

test("POST /api/payment/sepay-webhook: từ chối khi sai Authorization Apikey", async () => {
    const res = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey WRONG_KEY",
        },
        body: JSON.stringify({ transferType: "in", content: "ORD261201AAAAAA", transferAmount: 100000 }),
    });
    assert.equal(res.status, 401);
});

test("POST /api/payment/sepay-webhook: bỏ qua giao dịch tiền ra hoặc mã BMT web khác", async () => {
    const resOut = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
        },
        body: JSON.stringify({ transferType: "out", content: "ORD261201AAAAAA", transferAmount: 100000 }),
    });
    assert.equal(resOut.status, 200);
    assert.equal((await resOut.json()).ignored, true);

    const resBmt = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
        },
        body: JSON.stringify({ transferType: "in", content: "Chuyen khoan BMT99887766", transferAmount: 100000 }),
    });
    assert.equal(resBmt.status, 200);
    assert.equal((await resBmt.json()).ignored, true);
});

test("POST /api/payment/sepay-webhook: kiểm tra đủ tiền, cập nhật paid và trả về { success: true }", async () => {
    const { json: created } = await createSampleOrder(2); // 100,000 VND
    const code = created.data.code;

    // Thiếu tiền -> 400
    const underPaid = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
        },
        body: JSON.stringify({
            id: 9001,
            transferType: "in",
            content: `MBVCB.123.${code}.CT`,
            transferAmount: 90000,
        }),
    });
    assert.equal(underPaid.status, 400);

    // Đủ tiền -> 200 { success: true }
    const paidRes = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
        },
        body: JSON.stringify({
            id: 9002,
            gateway: "MBBank",
            referenceCode: "FT2633500123",
            transferType: "in",
            content: `MBVCB.123.${code}.CT`,
            transferAmount: 100000,
        }),
    });
    assert.equal(paidRes.status, 200);
    assert.deepEqual(await paidRes.json(), { success: true });

    // Kiểm tra lại status -> không cần fallback, confirmed: true ngay từ DB
    const statusRes = await fetch(`${baseUrl}/api/orders/${code}/status`);
    const statusJson = await statusRes.json();
    assert.equal(statusRes.status, 200);
    assert.equal(statusJson.data.confirmed, true);
    assert.equal(statusJson.data.status, "paid");
    assert.equal(statusJson.data.source, "database");
    assert.equal(lastFetchCall, null);

    // Webhook gửi lại lần 2 -> không báo lỗi, trả alreadyPaid
    const dupRes = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
        },
        body: JSON.stringify({
            id: 9002,
            transferType: "in",
            content: code,
            transferAmount: 100000,
        }),
    });
    assert.equal(dupRes.status, 200);
    assert.equal((await dupRes.json()).alreadyPaid, true);
});

test("GET /api/orders/:code/status: fallback gọi SePay transactions/list với Bearer token + User-Agent và tự cập nhật DB", async () => {
    const { json: created } = await createSampleOrder(1); // 50,000 VND
    const code = created.data.code;

    // Lần 1: SePay chưa có giao dịch -> confirmed: false
    const pendingRes = await fetch(`${baseUrl}/api/orders/${code}/status`);
    const pendingJson = await pendingRes.json();
    assert.equal(pendingRes.status, 200);
    assert.equal(pendingJson.data.confirmed, false);
    assert.equal(lastFetchCall.url, "https://my.sepay.vn/userapi/transactions/list?limit=5");
    assert.equal(lastFetchCall.options.headers.Authorization, "Bearer TEST_API_TOKEN_123456");
    assert.ok(lastFetchCall.options.headers["User-Agent"].includes("Mozilla/5.0"));

    // Lần 2: SePay trả về giao dịch BMT khác + giao dịch ORD khớp đủ tiền
    mockSepayTransactions = [
        {
            id: "111",
            amount_in: "50000.00",
            transaction_content: "BMT99999999",
        },
        {
            id: "222",
            bank_brand_name: "MBBank",
            reference_number: "FT99887766",
            amount_in: "50000.00",
            transaction_content: `Thanh toan don ${code}`,
        },
    ];

    const paidRes = await fetch(`${baseUrl}/api/orders/${code}/status`);
    const paidJson = await paidRes.json();
    assert.equal(paidRes.status, 200);
    assert.equal(paidJson.data.confirmed, true);
    assert.equal(paidJson.data.status, "paid");
    assert.equal(paidJson.data.source, "sepay_fallback");
    assert.equal(paidJson.data.referenceCode, "FT99887766");
    assert.equal(db.data.orders[0].status, "paid");
});

test("GET /api/orders & PATCH /api/orders/:code/status: liệt kê và cập nhật trạng thái đơn hàng", async () => {
    const unauthList = await fetch(`${baseUrl}/api/orders`);
    assert.equal(unauthList.status, 401);

    const { json: created } = await createSampleOrder(2); // 100,000 VND
    const code = created.data.code;

    const listRes = await fetch(`${baseUrl}/api/orders`, {
        headers: { Authorization: `Bearer ${userToken}` },
    });
    const listJson = await listRes.json();
    assert.equal(listRes.status, 200);
    assert.equal(listJson.data.length, 1);
    assert.equal(listJson.data[0].code, code);

    // User thường bị chặn 403 khi tự đổi trạng thái đơn hàng
    const userPatch = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ status: "shipping" }),
    });
    assert.equal(userPatch.status, 403);

    const invalidPatch = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "invalid_status" }),
    });
    assert.equal(invalidPatch.status, 400);

    // Nhảy cóc từ pending -> shipping bị chặn (chỉ được đi 1 chiều từng bước)
    const skipStepRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "shipping" }),
    });
    assert.equal(skipStepRes.status, 400);

    // Đi từng bước hợp lệ: pending -> paid -> processing -> shipping
    for (const step of [
        { status: "paid" },
        { status: "processing" },
        { status: "shipping", note: "Đang giao nhanh" },
    ]) {
        const res = await fetch(`${baseUrl}/api/orders/${code}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${adminToken}`,
            },
            body: JSON.stringify(step),
        });
        const json = await res.json();
        assert.equal(res.status, 200);
        assert.equal(json.data.status, step.status);
    }

    assert.equal(db.data.orders[0].status, "shipping");
    assert.equal(db.data.orders[0].statusNote, "Đang giao nhanh");

    // Đi ngược shipping -> processing bị chặn 400
    const backwardRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "processing" }),
    });
    assert.equal(backwardRes.status, 400);

    // Không cho hủy khi đang giao hàng (shipping)
    const cancelShippingRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "cancelled", cancelReason: "Không giao được" }),
    });
    assert.equal(cancelShippingRes.status, 400);

    // Hoàn thành đơn hàng: shipping -> completed
    const completedRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "completed" }),
    });
    assert.equal(completedRes.status, 200);

    // Đã hoàn thành thì không thể đổi sang trạng thái khác
    const afterCompletedRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "cancelled", cancelReason: "Thử hủy" }),
    });
    assert.equal(afterCompletedRes.status, 400);

    const statusCheck = await fetch(`${baseUrl}/api/orders/${code}/status`);
    const statusCheckJson = await statusCheck.json();
    assert.equal(statusCheck.status, 200);
    assert.equal(statusCheckJson.data.confirmed, true);
    assert.equal(statusCheckJson.data.source, "database");
});

test("PATCH /api/orders/:code/status: Admin hủy đơn bắt buộc có lý do và khóa trạng thái sau khi hủy", async () => {
    const { json: created } = await createSampleOrder(1);
    const code = created.data.code;

    // Thiếu lý do -> 400
    const missingReasonRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "cancelled", cancelReason: "   " }),
    });
    assert.equal(missingReasonRes.status, 400);

    // Có lý do -> 200 và lưu cancelReason + cancelledAt
    const cancelOkRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "cancelled", cancelReason: "Hết hàng trong kho" }),
    });
    const cancelOkJson = await cancelOkRes.json();
    assert.equal(cancelOkRes.status, 200);
    assert.equal(cancelOkJson.data.status, "cancelled");
    assert.equal(cancelOkJson.data.cancelReason, "Hết hàng trong kho");
    assert.ok(cancelOkJson.data.cancelledAt);

    // Đã hủy không thể chuyển lại sang paid
    const reopenRes = await fetch(`${baseUrl}/api/orders/${code}/status`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ status: "paid" }),
    });
    assert.equal(reopenRes.status, 400);
});

test("POST /api/orders/:code/cancel & buy-again: User hủy đơn pending và mua lại vào giỏ hàng", async () => {
    const { json: created } = await createSampleOrder(2);
    const code = created.data.code;

    // Hủy đơn thiếu lý do -> 400
    const missingReason = await fetch(`${baseUrl}/api/orders/${code}/cancel`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ reason: "   " }),
    });
    assert.equal(missingReason.status, 400);

    // Hủy đơn pending có lý do -> thành công
    const cancelRes = await fetch(`${baseUrl}/api/orders/${code}/cancel`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ reason: "Đổi ý" }),
    });
    const cancelJson = await cancelRes.json();
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelJson.data.status, "cancelled");
    assert.equal(cancelJson.data.cancelReason, "Đổi ý");

    // Hủy lại đơn đã hủy -> 400
    const cancelAgain = await fetch(`${baseUrl}/api/orders/${code}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
    });
    assert.equal(cancelAgain.status, 400);

    // Mua lại đơn cũ -> đưa sản phẩm vào giỏ trong DB
    const buyAgainRes = await fetch(`${baseUrl}/api/orders/${code}/buy-again`, {
        method: "POST",
        headers: { Authorization: `Bearer ${userToken}` },
    });
    const buyAgainJson = await buyAgainRes.json();
    assert.equal(buyAgainRes.status, 200);
    assert.equal(buyAgainJson.data.addedCount, 1);
    assert.equal(buyAgainJson.data.items[0].quantity, 2);
});

test("resourceRouter: không public collection orders", async () => {
    const res = await fetch(`${baseUrl}/orders`);
    assert.equal(res.status, 404);
});

test("SePay theo .env: không hardcode MBBank, lọc đúng accountNumber ở fallback & webhook", async () => {
    const saved = {
        SEPAY_BANK_CODE: process.env.SEPAY_BANK_CODE,
        SEPAY_BANK_NAME: process.env.SEPAY_BANK_NAME,
        SEPAY_BANK_BIN: process.env.SEPAY_BANK_BIN,
        SEPAY_ACCOUNT_NUMBER: process.env.SEPAY_ACCOUNT_NUMBER,
        SEPAY_ACCOUNT_NAME: process.env.SEPAY_ACCOUNT_NAME,
    };

    try {
        // Khi xóa biến ngân hàng trong .env, không tự fallback sang MBBank/970422 và không sinh QR lỗi
        delete process.env.SEPAY_BANK_CODE;
        delete process.env.SEPAY_BANK_NAME;
        delete process.env.SEPAY_BANK_BIN;
        delete process.env.SEPAY_ACCOUNT_NUMBER;
        delete process.env.SEPAY_ACCOUNT_NAME;

        const emptyCfg = getSepayConfig();
        assert.equal(emptyCfg.bankCode, "");
        assert.equal(emptyCfg.bankName, "");
        assert.equal(emptyCfg.bankBin, "");
        assert.equal(buildSepayQrUrl({ amount: 50000, orderCode: "ORDTEST1", config: emptyCfg }), "");

        // Khi cấu hình TPBank trong .env -> QR, bankInfo, fallback gateway và kiểm tra STK đều theo TPBank
        process.env.SEPAY_BANK_CODE = "TPBank";
        process.env.SEPAY_BANK_NAME = "TPBank (Ngân hàng Tiên Phong)";
        process.env.SEPAY_BANK_BIN = "970423";
        process.env.SEPAY_ACCOUNT_NUMBER = "28807102007";
        process.env.SEPAY_ACCOUNT_NAME = "NGUYEN TRAN DINH AN";

        const { json: created } = await createSampleOrder(1); // 50,000 VND
        const code = created.data.code;
        assert.equal(created.data.bankInfo.bankCode, "TPBank");
        assert.equal(created.data.bankInfo.bankBin, "970423");
        assert.equal(created.data.bankInfo.accountNumber, "28807102007");
        assert.ok(created.data.qrUrl.includes("bank=TPBank"));
        assert.ok(created.data.qrUrl.includes("acc=28807102007"));

        // Fallback bỏ qua giao dịch khác số tài khoản và lấy gateway theo bankCode .env khi thiếu bank_brand_name
        const matched = findMatchingSepayTransaction(
            [
                {
                    id: "tx-wrong-acc",
                    account_number: "9999999999",
                    amount_in: "50000.00",
                    transaction_content: `Thanh toan ${code}`,
                },
                {
                    id: "tx-right-acc",
                    account_number: "28807102007",
                    amount_in: "50000.00",
                    transaction_content: `Thanh toan ${code}`,
                },
            ],
            {
                orderCode: code,
                requiredAmount: 50000,
                orderPrefix: "ORD",
                accountNumber: "28807102007",
                bankCode: "TPBank",
            },
        );
        assert.equal(matched?.transactionId, "tx-right-acc");
        assert.equal(matched?.gateway, "TPBank");

        // Webhook sai số tài khoản -> ignored: true, không tự đánh dấu đã thanh toán
        const wrongAccWebhook = await fetch(`${baseUrl}/api/payment/sepay-webhook`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: "Apikey TEST_WEBHOOK_KEY_123456",
            },
            body: JSON.stringify({
                id: 9901,
                accountNumber: "0000000000",
                gateway: "MBBank",
                transferType: "in",
                content: code,
                transferAmount: 50000,
            }),
        });
        assert.equal(wrongAccWebhook.status, 200);
        assert.equal((await wrongAccWebhook.json()).ignored, true);
        assert.equal(db.data.orders[0].status, "pending");
    } finally {
        Object.assign(process.env, saved);
    }
});
