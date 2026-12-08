import { timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const BROWSER_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

const SEPAY_TRANSACTIONS_URL = "https://my.sepay.vn/userapi/transactions/list";

export function getSepayConfig() {
    const orderPrefix = (process.env.SEPAY_ORDER_PREFIX || "ORD").trim().toUpperCase() || "ORD";
    const bankCode = (process.env.SEPAY_BANK_CODE || "").trim();
    const bankName = (process.env.SEPAY_BANK_NAME || bankCode).trim();
    return {
        bankCode,
        bankName,
        bankBin: (process.env.SEPAY_BANK_BIN || "").trim(),
        accountNumber: (process.env.SEPAY_ACCOUNT_NUMBER || "").trim(),
        accountName: (process.env.SEPAY_ACCOUNT_NAME || "").trim(),
        orderPrefix,
        webhookKey: (process.env.SEPAY_WEBHOOK_KEY || "").trim(),
        apiToken: (process.env.SEPAY_API_TOKEN || "").trim(),
    };
}

export function getPublicBankInfo(config = getSepayConfig()) {
    return {
        bankCode: config.bankCode,
        bankName: config.bankName,
        bankBin: config.bankBin,
        accountNumber: config.accountNumber,
        accountName: config.accountName,
        orderPrefix: config.orderPrefix,
    };
}

export function buildSepayQrUrl({ amount, orderCode, config = getSepayConfig() }) {
    if (!config?.accountNumber || !config?.bankCode) return "";
    const params = new URLSearchParams({
        acc: config.accountNumber,
        bank: config.bankCode,
        amount: String(Math.max(0, Math.round(Number(amount) || 0))),
        des: String(orderCode || "").trim(),
    });
    return `https://qr.sepay.vn/img?${params.toString()}`;
}

export function normalizeBankAccount(value) {
    return String(value || "").replace(/\s+/g, "").toUpperCase();
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Tách mã đơn hàng theo tiền tố cấu hình (mặc định ORD) từ nội dung chuyển khoản,
 * tách biệt hoàn toàn với các tiền tố khác như BMT.
 */
export function extractOrderCode(content, prefix = getSepayConfig().orderPrefix) {
    if (typeof content !== "string" || !content.trim()) return null;
    const normalizedPrefix = String(prefix || "ORD").trim().toUpperCase();
    if (!normalizedPrefix) return null;

    const pattern = new RegExp(
        `(?:^|[^A-Z0-9])(${escapeRegex(normalizedPrefix)}[A-Z0-9]{4,24})(?![A-Z0-9])`,
        "i",
    );
    const match = content.match(pattern);
    return match ? match[1].toUpperCase() : null;
}

/**
 * Xác thực header Authorization dạng "Apikey <SEPAY_WEBHOOK_KEY>" bằng timingSafeEqual.
 */
export function verifyWebhookAuthorization(authHeader, expectedKey = getSepayConfig().webhookKey) {
    if (typeof authHeader !== "string" || !expectedKey) return false;
    const match = authHeader.trim().match(/^Apikey\s+(.+)$/i);
    if (!match) return false;

    const providedBuf = Buffer.from(match[1].trim(), "utf8");
    const expectedBuf = Buffer.from(expectedKey, "utf8");
    if (providedBuf.length !== expectedBuf.length) return false;

    return timingSafeEqual(providedBuf, expectedBuf);
}

async function fetchSepayViaCurl(url, apiToken) {
    const curlBin = process.platform === "win32" ? "curl.exe" : "curl";
    const { stdout } = await execFileAsync(
        curlBin,
        [
            "-sS",
            "-m",
            "5",
            "-H",
            `Authorization: Bearer ${apiToken}`,
            "-H",
            `User-Agent: ${BROWSER_USER_AGENT}`,
            url,
        ],
        { windowsHide: true, maxBuffer: 1024 * 1024 },
    );

    const payload = JSON.parse(String(stdout || "").trim() || "{}");
    if (payload?.status && Number(payload.status) >= 400) {
        return {
            ok: false,
            transactions: [],
            error: payload.error || `SePay API trả về mã ${payload.status}`,
        };
    }

    const transactions = Array.isArray(payload?.transactions) ? payload.transactions : [];
    return { ok: true, transactions, error: null };
}

/**
 * Gọi fallback API của SePay để lấy danh sách giao dịch gần nhất.
 * Dùng curl hệ thống trên runtime thật (giống dat-san-bmt-24h) để không bị Cloudflare chặn TLS của Node fetch.
 */
export async function fetchRecentSepayTransactions({
    apiToken = getSepayConfig().apiToken,
    limit = 5,
    fetchImpl,
} = {}) {
    if (!apiToken) {
        return { ok: false, transactions: [], error: "Thiếu SEPAY_API_TOKEN" };
    }

    const url = `${SEPAY_TRANSACTIONS_URL}?limit=${encodeURIComponent(String(limit))}`;

    // Trên máy thật (không inject mock fetch), ưu tiên curl hệ thống như dat-san-bmt-24h
    if (!fetchImpl) {
        try {
            return await fetchSepayViaCurl(url, apiToken);
        } catch {
            // Nếu máy không có curl hoặc parse lỗi, thử tiếp qua fetch chuẩn bên dưới
        }
    }

    const doFetch = fetchImpl || fetch;
    const response = await doFetch(url, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${apiToken}`,
            Accept: "application/json",
            "User-Agent": BROWSER_USER_AGENT,
        },
    });

    if (!response.ok) {
        const isCloudflare =
            response.status === 403 &&
            String(response.headers?.get?.("server") || "").toLowerCase().includes("cloudflare");
        return {
            ok: false,
            transactions: [],
            error: isCloudflare
                ? "Cloudflare chặn truy vấn SePay API (HTTP 403)"
                : `SePay API trả về mã ${response.status}`,
        };
    }

    const payload = await response.json();
    const transactions = Array.isArray(payload?.transactions) ? payload.transactions : [];
    return { ok: true, transactions, error: null };
}

/**
 * Tìm giao dịch tiền vào khớp mã đơn hàng và số tiền tối thiểu trong danh sách từ SePay API.
 */
export function findMatchingSepayTransaction(
    transactions,
    {
        orderCode,
        requiredAmount,
        orderPrefix = getSepayConfig().orderPrefix,
        accountNumber = getSepayConfig().accountNumber,
        bankCode = getSepayConfig().bankCode,
    },
) {
    if (!Array.isArray(transactions) || !orderCode) return null;
    const targetCode = String(orderCode).trim().toUpperCase();
    const minAmount = Number(requiredAmount) || 0;
    const expectedAcc = normalizeBankAccount(accountNumber);

    for (const tx of transactions) {
        if (!tx || typeof tx !== "object") continue;

        const txAcc = normalizeBankAccount(tx.account_number ?? tx.accountNumber);
        if (expectedAcc && txAcc && txAcc !== expectedAcc) continue;

        const amountIn = Number(tx.amount_in ?? (tx.transferType === "in" ? tx.transferAmount : 0));
        if (!Number.isFinite(amountIn) || amountIn <= 0 || amountIn < minAmount) continue;

        const rawContent = String(tx.transaction_content ?? tx.content ?? "");
        const matchedCode = extractOrderCode(rawContent, orderPrefix);
        if (matchedCode === targetCode) {
            return {
                amount: amountIn,
                transactionId: tx.id ? String(tx.id) : null,
                referenceCode: tx.reference_number || tx.referenceCode || null,
                gateway: tx.bank_brand_name || tx.gateway || bankCode || "",
                transferContent: rawContent,
                transactionDate: tx.transaction_date || tx.transactionDate || null,
            };
        }
    }

    return null;
}
