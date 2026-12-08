const PAID_STATUSES = new Set(["paid", "processing", "shipping", "completed"]);

const STATUS_META = [
    { status: "pending", label: "Chờ thanh toán" },
    { status: "paid", label: "Đã thanh toán" },
    { status: "processing", label: "Đang xử lý" },
    { status: "shipping", label: "Đang giao" },
    { status: "completed", label: "Hoàn thành" },
    { status: "cancelled", label: "Đã hủy" },
];

const RANGE_OPTIONS = {
    "7d": { key: "7d", label: "7 ngày qua", days: 7 },
    "30d": { key: "30d", label: "30 ngày qua", days: 30 },
    "1y": { key: "1y", label: "Năm nay", days: 365 },
    all: { key: "all", label: "Toàn thời gian", days: null },
};

function toDateKey(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function toMonthKey(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    return `${yyyy}-${mm}`;
}

function getOrderRevenue(order) {
    return Number(order.paidAmount) || Number(order.totalAmount) || 0;
}

function getOrderTimestamp(order) {
    const raw = PAID_STATUSES.has(order.status) ? order.paidAt || order.createdAt : order.createdAt;
    const ms = raw ? new Date(raw).getTime() : 0;
    return Number.isNaN(ms) ? 0 : ms;
}

export function normalizeRange(rawRange) {
    const key = String(rawRange || "7d").trim().toLowerCase();
    return RANGE_OPTIONS[key] || RANGE_OPTIONS["7d"];
}

function buildRevenueSeries(paidOrders, rangeConfig, now) {
    if (rangeConfig.key === "1y" || rangeConfig.key === "all") {
        // 12 tháng gần nhất
        const buckets = [];
        const bucketMap = new Map();
        for (let i = 11; i >= 0; i -= 1) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const key = toMonthKey(d);
            const item = {
                key,
                label: `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`,
                revenue: 0,
                ordersCount: 0,
            };
            buckets.push(item);
            bucketMap.set(key, item);
        }

        for (const order of paidOrders) {
            const ts = getOrderTimestamp(order);
            if (!ts) continue;
            const bucket = bucketMap.get(toMonthKey(new Date(ts)));
            if (bucket) {
                bucket.revenue += getOrderRevenue(order);
                bucket.ordersCount += 1;
            }
        }
        return buckets;
    }

    const days = rangeConfig.days || 7;
    const buckets = [];
    const bucketMap = new Map();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    for (let i = days - 1; i >= 0; i -= 1) {
        const d = new Date(startOfToday.getTime() - i * 24 * 60 * 60 * 1000);
        const key = toDateKey(d);
        const dd = String(d.getDate()).padStart(2, "0");
        const mm = String(d.getMonth() + 1).padStart(2, "0");
        const item = {
            key,
            label: `${dd}/${mm}`,
            revenue: 0,
            ordersCount: 0,
        };
        buckets.push(item);
        bucketMap.set(key, item);
    }

    for (const order of paidOrders) {
        const ts = getOrderTimestamp(order);
        if (!ts) continue;
        const bucket = bucketMap.get(toDateKey(new Date(ts)));
        if (bucket) {
            bucket.revenue += getOrderRevenue(order);
            bucket.ordersCount += 1;
        }
    }

    return buckets;
}

export function computeAdminStats({
    orders = [],
    users = [],
    products = [],
    reviews = [],
    range = "7d",
    now = new Date(),
} = {}) {
    const rangeConfig = normalizeRange(range);
    const cutoffMs =
        rangeConfig.days !== null
            ? now.getTime() - rangeConfig.days * 24 * 60 * 60 * 1000
            : null;

    const isInRange = (isoDate) => {
        if (cutoffMs === null) return true;
        if (!isoDate) return false;
        const ms = new Date(isoDate).getTime();
        return !Number.isNaN(ms) && ms >= cutoffMs;
    };

    const rangedOrders = orders.filter((o) => isInRange(PAID_STATUSES.has(o.status) ? o.paidAt || o.createdAt : o.createdAt));
    const paidRangedOrders = rangedOrders.filter((o) => PAID_STATUSES.has(o.status));
    const allPaidOrders = orders.filter((o) => PAID_STATUSES.has(o.status));

    const totalRevenue = paidRangedOrders.reduce((sum, o) => sum + getOrderRevenue(o), 0);
    const allTimeRevenue = allPaidOrders.reduce((sum, o) => sum + getOrderRevenue(o), 0);

    const paidOrders = paidRangedOrders.length;
    const pendingOrders = rangedOrders.filter((o) => o.status === "pending").length;
    const cancelledOrders = rangedOrders.filter((o) => o.status === "cancelled").length;
    const failedOrders = rangedOrders.filter((o) => o.status === "failed").length;
    const totalOrders = rangedOrders.length;
    const conversionRate = totalOrders > 0 ? Number(((paidOrders / totalOrders) * 100).toFixed(1)) : 0;

    const customers = users.filter((u) => u.role !== "admin");
    const newCustomers = customers.filter((u) => isInRange(u.createdAt)).length;

    const lowStockProducts = products.filter((p) => Number(p.ton_kho ?? 0) < 20).length;

    const totalReviews = reviews.length;
    const averageRating =
        totalReviews > 0
            ? Number((reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews).toFixed(1))
            : 0;

    const revenueSeries = buildRevenueSeries(allPaidOrders, rangeConfig, now);

    const statusBreakdown = STATUS_META.map(({ status, label }) => {
        const matched = rangedOrders.filter((o) => o.status === status);
        const count = matched.length;
        const amount = matched.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
        const percent = totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0;
        return { status, label, count, percent, amount };
    });

    // Top sản phẩm bán chạy (ưu tiên đơn đã thanh toán trong khoảng thời gian; fallback sang tất cả đơn paid)
    const productStatsMap = new Map();
    const productLookup = new Map(products.map((p) => [String(p.id), p]));
    const sourceOrdersForTop = paidRangedOrders.length > 0 ? paidRangedOrders : allPaidOrders;

    for (const order of sourceOrdersForTop) {
        for (const item of order.items || []) {
            const key = String(item.id || item.ten || "");
            if (!key) continue;
            const existing = productStatsMap.get(key) || {
                id: String(item.id || ""),
                ten: item.ten || productLookup.get(String(item.id))?.ten || key,
                hinh_anh: item.hinh_anh || productLookup.get(String(item.id))?.hinh_anh || "",
                quantitySold: 0,
                revenue: 0,
            };
            const qty = Number(item.quantity) || 0;
            const sub = Number(item.subtotal) || (Number(item.gia) || 0) * qty;
            existing.quantitySold += qty;
            existing.revenue += sub;
            productStatsMap.set(key, existing);
        }
    }

    const topProducts = Array.from(productStatsMap.values())
        .sort((a, b) => b.revenue - a.revenue || b.quantitySold - a.quantitySold)
        .slice(0, 5);

    const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => {
        const count = reviews.filter((r) => Number(r.rating) === star).length;
        const percent = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
        return { star, count, percent };
    });

    const recentOrders = [...orders]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .slice(0, 8)
        .map((o) => ({
            id: o.id,
            code: o.code,
            customerName: o.customerName || o.customerEmail || "Khách lẻ",
            customerEmail: o.customerEmail || "",
            totalAmount: Number(o.totalAmount) || 0,
            paidAmount: Number(o.paidAmount) || 0,
            status: o.status || "pending",
            itemsCount: Array.isArray(o.items)
                ? o.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
                : 0,
            createdAt: o.createdAt,
            paidAt: o.paidAt || null,
        }));

    const recentReviews = [...reviews]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .slice(0, 5)
        .map((r) => ({
            id: r.id,
            productId: r.productId || null,
            productName: r.productName || "",
            author: r.author || "",
            rating: Number(r.rating) || 0,
            title: r.title || "",
            comment: r.comment || "",
            createdAt: r.createdAt || null,
        }));

    return {
        range: rangeConfig,
        kpis: {
            totalRevenue,
            allTimeRevenue,
            totalOrders,
            allTimeOrders: orders.length,
            paidOrders,
            pendingOrders,
            cancelledOrders,
            failedOrders,
            conversionRate,
            totalCustomers: customers.length,
            totalUsers: users.length,
            newCustomers,
            totalProducts: products.length,
            lowStockProducts,
            totalReviews,
            averageRating,
        },
        revenueSeries,
        statusBreakdown,
        topProducts,
        ratingBreakdown,
        recentOrders,
        recentReviews,
    };
}
