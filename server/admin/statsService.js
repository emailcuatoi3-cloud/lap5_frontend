const PAID_STATUSES = new Set(["paid", "processing", "shipping", "completed"]);

const STATUS_META = [
    { status: "completed", label: "Hoàn thành" },
    { status: "paid", label: "Đã thanh toán" },
    { status: "processing", label: "Đang xử lý" },
    { status: "shipping", label: "Đang giao" },
    { status: "pending", label: "Chờ thanh toán" },
    { status: "cancelled", label: "Đã hủy" },
];

const PRESET_LABELS = {
    today: "Hôm nay",
    "7d": "7 ngày qua",
    "30d": "30 ngày qua",
    month: "Tháng này",
    last_month: "Tháng trước",
    year: "Năm nay",
    all: "Toàn thời gian",
    custom: "Tùy chỉnh",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function toDateKey(date) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function parseDateKeyStart(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
}

function parseDateKeyEnd(key) {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d, 23, 59, 59, 999);
}

function addDaysKey(key, deltaDays) {
    const dt = parseDateKeyStart(key);
    dt.setDate(dt.getDate() + deltaDays);
    return toDateKey(dt);
}

function diffDaysInclusive(fromKey, toKey) {
    const start = parseDateKeyStart(fromKey).getTime();
    const end = parseDateKeyStart(toKey).getTime();
    return Math.round((end - start) / DAY_MS) + 1;
}

function getOrderRevenue(order) {
    return Number(order.paidAmount) || Number(order.totalAmount) || 0;
}

function getOrderDateKey(order) {
    const raw = PAID_STATUSES.has(order.status) ? order.paidAt || order.createdAt : order.createdAt;
    if (!raw) return "";
    const dt = new Date(raw);
    if (Number.isNaN(dt.getTime())) return "";
    return toDateKey(dt);
}

function getCustomerKey(order) {
    if (order.userId) return `u:${order.userId}`;
    const email = String(order.customerEmail || "").trim().toLowerCase();
    if (email) return `e:${email}`;
    return `n:${String(order.customerName || "khach").trim().toLowerCase()}`;
}

export function resolveStatsRange({ preset = "30d", from = "", to = "", now = new Date() } = {}) {
    let normalized = String(preset || "30d").trim().toLowerCase();
    if (normalized === "1y") normalized = "year";
    if (!PRESET_LABELS[normalized]) normalized = "30d";

    const todayKey = toDateKey(now);
    let fromKey = "";
    let toKey = todayKey;
    let prevFromKey = "";
    let prevToKey = "";

    if (normalized === "today") {
        fromKey = todayKey;
        toKey = todayKey;
        prevFromKey = addDaysKey(todayKey, -1);
        prevToKey = prevFromKey;
    } else if (normalized === "7d") {
        fromKey = addDaysKey(todayKey, -6);
        toKey = todayKey;
        prevToKey = addDaysKey(fromKey, -1);
        prevFromKey = addDaysKey(prevToKey, -6);
    } else if (normalized === "30d") {
        fromKey = addDaysKey(todayKey, -29);
        toKey = todayKey;
        prevToKey = addDaysKey(fromKey, -1);
        prevFromKey = addDaysKey(prevToKey, -29);
    } else if (normalized === "month") {
        fromKey = toDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
        toKey = todayKey;
        prevFromKey = toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
        prevToKey = toDateKey(new Date(now.getFullYear(), now.getMonth(), 0));
    } else if (normalized === "last_month") {
        fromKey = toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
        toKey = toDateKey(new Date(now.getFullYear(), now.getMonth(), 0));
        prevFromKey = toDateKey(new Date(now.getFullYear(), now.getMonth() - 2, 1));
        prevToKey = toDateKey(new Date(now.getFullYear(), now.getMonth() - 1, 0));
    } else if (normalized === "year") {
        fromKey = `${now.getFullYear()}-01-01`;
        toKey = todayKey;
        prevFromKey = `${now.getFullYear() - 1}-01-01`;
        prevToKey = `${now.getFullYear() - 1}-12-31`;
    } else if (normalized === "all") {
        fromKey = toDateKey(new Date(now.getFullYear(), now.getMonth() - 11, 1));
        toKey = todayKey;
        prevFromKey = "";
        prevToKey = "";
    } else if (normalized === "custom") {
        fromKey = DATE_RE.test(from) ? from : addDaysKey(todayKey, -29);
        toKey = DATE_RE.test(to) ? to : todayKey;
        if (fromKey > toKey) {
            return { ok: false, error: "Ngày bắt đầu không được lớn hơn ngày kết thúc." };
        }
        const span = diffDaysInclusive(fromKey, toKey);
        if (span > 366) {
            return { ok: false, error: "Khoảng thời gian tùy chỉnh tối đa 366 ngày." };
        }
        prevToKey = addDaysKey(fromKey, -1);
        prevFromKey = addDaysKey(prevToKey, -(span - 1));
    }

    const daysCount = diffDaysInclusive(fromKey, toKey);
    const granularity = normalized === "all" || daysCount > 120 ? "month" : daysCount > 45 ? "week" : "day";

    return {
        ok: true,
        range: {
            preset: normalized,
            key: normalized,
            label: PRESET_LABELS[normalized],
            from: fromKey,
            to: toKey,
            prevFrom: prevFromKey,
            prevTo: prevToKey,
            daysCount,
            granularity,
            isAllTime: normalized === "all",
        },
    };
}

function buildRevenueSeries(curOrders, prevOrders, range, now) {
    const buckets = [];
    const gran = range.granularity;

    if (gran === "month") {
        const startDt = range.isAllTime
            ? new Date(now.getFullYear(), now.getMonth() - 11, 1)
            : parseDateKeyStart(range.from);
        const endDt = parseDateKeyStart(range.to);
        let cur = new Date(startDt.getFullYear(), startDt.getMonth(), 1);
        let pOffset = 0;

        while (cur <= endDt) {
            const bFrom = toDateKey(new Date(cur.getFullYear(), cur.getMonth(), 1));
            const monthLast = toDateKey(new Date(cur.getFullYear(), cur.getMonth() + 1, 0));
            const bTo = monthLast < range.to ? monthLast : range.to;
            const span = diffDaysInclusive(bFrom, bTo);
            const pFrom = range.prevFrom ? addDaysKey(range.prevFrom, pOffset) : "";
            const pTo = pFrom ? addDaysKey(pFrom, span - 1) : "";

            buckets.push({
                key: bFrom.slice(0, 7),
                label: `T${cur.getMonth() + 1}/${String(cur.getFullYear()).slice(-2)}`,
                from: bFrom,
                to: bTo,
                pFrom,
                pTo,
                revenue: 0,
                prevRevenue: 0,
                ordersCount: 0,
                prevOrdersCount: 0,
                cancelledCount: 0,
            });
            pOffset += span;
            cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
        }
    } else if (gran === "week") {
        let bFrom = range.from;
        let pOffset = 0;
        while (bFrom <= range.to) {
            const candEnd = addDaysKey(bFrom, 6);
            const bTo = candEnd < range.to ? candEnd : range.to;
            const span = diffDaysInclusive(bFrom, bTo);
            const pFrom = range.prevFrom ? addDaysKey(range.prevFrom, pOffset) : "";
            const pTo = pFrom ? addDaysKey(pFrom, span - 1) : "";

            buckets.push({
                key: bFrom,
                label: `${bFrom.slice(8, 10)}/${bFrom.slice(5, 7)}`,
                from: bFrom,
                to: bTo,
                pFrom,
                pTo,
                revenue: 0,
                prevRevenue: 0,
                ordersCount: 0,
                prevOrdersCount: 0,
                cancelledCount: 0,
            });
            pOffset += span;
            bFrom = addDaysKey(bFrom, 7);
        }
    } else {
        let bFrom = range.from;
        let pOffset = 0;
        while (bFrom <= range.to) {
            const pFrom = range.prevFrom ? addDaysKey(range.prevFrom, pOffset) : "";
            buckets.push({
                key: bFrom,
                label: `${bFrom.slice(8, 10)}/${bFrom.slice(5, 7)}`,
                from: bFrom,
                to: bFrom,
                pFrom,
                pTo: pFrom,
                revenue: 0,
                prevRevenue: 0,
                ordersCount: 0,
                prevOrdersCount: 0,
                cancelledCount: 0,
            });
            pOffset += 1;
            bFrom = addDaysKey(bFrom, 1);
        }
    }

    for (const order of curOrders) {
        const dk = getOrderDateKey(order);
        if (!dk) continue;
        for (const bk of buckets) {
            if (dk >= bk.from && dk <= bk.to) {
                if (PAID_STATUSES.has(order.status)) {
                    bk.revenue += getOrderRevenue(order);
                    bk.ordersCount += 1;
                } else if (order.status === "cancelled") {
                    bk.cancelledCount += 1;
                }
                break;
            }
        }
    }

    for (const order of prevOrders) {
        if (!PAID_STATUSES.has(order.status)) continue;
        const dk = getOrderDateKey(order);
        if (!dk) continue;
        for (const bk of buckets) {
            if (bk.pFrom && dk >= bk.pFrom && dk <= bk.pTo) {
                bk.prevRevenue += getOrderRevenue(order);
                bk.prevOrdersCount += 1;
                break;
            }
        }
    }

    return buckets;
}

function buildPeakHours(orders) {
    const hourCounts = Array.from({ length: 24 }, () => 0);
    for (const o of orders) {
        if (o.status === "cancelled") continue;
        const dt = o.createdAt ? new Date(o.createdAt) : null;
        if (!dt || Number.isNaN(dt.getTime())) continue;
        hourCounts[dt.getHours()] += 1;
    }

    const slots = [];
    for (let h = 0; h < 24; h += 2) {
        const count = hourCounts[h] + hourCounts[h + 1];
        const s1 = String(h).padStart(2, "0");
        const s2 = String(h + 2).padStart(2, "0");
        slots.push({
            label: `${s1}:00–${s2}:00`,
            shortLabel: `${s1}-${s2}h`,
            count,
        });
    }
    return slots;
}

function buildInsights({ kpis, topProducts, peakHours, cancellations }) {
    const out = [];
    if (kpis.prevRevenue > 0) {
        const pct = Number((((kpis.totalRevenue - kpis.prevRevenue) / kpis.prevRevenue) * 100).toFixed(1));
        out.push({
            type: pct >= 0 ? "positive" : "warning",
            text: `${pct >= 0 ? `Doanh thu tăng ${pct}%` : `Doanh thu giảm ${Math.abs(pct)}%`} so với kỳ trước.`,
        });
    } else if (kpis.totalRevenue > 0) {
        out.push({
            type: "positive",
            text: `Ghi nhận ${kpis.paidOrders} đơn thanh toán mới trong kỳ.`,
        });
    }

    if (kpis.pendingOrders > 0) {
        out.push({
            type: "warning",
            text: `Đang có ${kpis.pendingOrders} đơn chờ thanh toán cần theo dõi.`,
        });
    }

    if (topProducts.length > 0) {
        out.push({
            type: "info",
            text: `Sản phẩm dẫn đầu doanh thu: ${topProducts[0].ten} (${topProducts[0].quantitySold} đã bán).`,
        });
    }

    const busiest = [...peakHours].sort((a, b) => b.count - a.count)[0];
    if (busiest && busiest.count > 0) {
        out.push({
            type: "info",
            text: `Khung giờ đặt hàng đông nhất: ${busiest.label} (${busiest.count} đơn).`,
        });
    }

    if (kpis.lowStockProducts > 0) {
        out.push({
            type: "warning",
            text: `Có ${kpis.lowStockProducts} sản phẩm tồn kho dưới 20 cần nhập thêm.`,
        });
    }

    if (cancellations.total > 0) {
        out.push({
            type: "warning",
            text: `Tỷ lệ hủy đơn trong kỳ: ${cancellations.rate}% (${cancellations.total} đơn).`,
        });
    }

    return out;
}

export function computeAdminStats({
    orders = [],
    users = [],
    products = [],
    reviews = [],
    preset,
    range,
    from = "",
    to = "",
    productId = "",
    status = "all",
    now = new Date(),
} = {}) {
    const resolved = resolveStatsRange({
        preset: preset || range || "30d",
        from,
        to,
        now,
    });
    if (!resolved.ok) {
        return { ok: false, error: resolved.error };
    }
    const rangeCfg = resolved.range;

    const cleanProductId = String(productId || "").trim();
    const cleanStatus = String(status || "all").trim().toLowerCase();

    // Lọc trước theo sản phẩm & trạng thái (nếu người dùng chọn bộ lọc)
    const scopedOrders = orders.filter((order) => {
        if (cleanProductId) {
            const hasProd = (order.items || []).some((it) => String(it.id) === cleanProductId);
            if (!hasProd) return false;
        }
        if (cleanStatus && cleanStatus !== "all") {
            if (cleanStatus === "paid_group") {
                if (!PAID_STATUSES.has(order.status)) return false;
            } else if (String(order.status || "").toLowerCase() !== cleanStatus) {
                return false;
            }
        }
        return true;
    });

    const inPeriod = (order, startKey, endKey) => {
        const dk = getOrderDateKey(order);
        return Boolean(dk && dk >= startKey && dk <= endKey);
    };

    const curOrders = rangeCfg.isAllTime
        ? scopedOrders
        : scopedOrders.filter((o) => inPeriod(o, rangeCfg.from, rangeCfg.to));
    const prevOrders =
        !rangeCfg.isAllTime && rangeCfg.prevFrom
            ? scopedOrders.filter((o) => inPeriod(o, rangeCfg.prevFrom, rangeCfg.prevTo))
            : [];

    const curPaidOrders = curOrders.filter((o) => PAID_STATUSES.has(o.status));
    const prevPaidOrders = prevOrders.filter((o) => PAID_STATUSES.has(o.status));
    const allPaidOrders = scopedOrders.filter((o) => PAID_STATUSES.has(o.status));

    const totalRevenue = curPaidOrders.reduce((sum, o) => sum + getOrderRevenue(o), 0);
    const prevRevenue = prevPaidOrders.reduce((sum, o) => sum + getOrderRevenue(o), 0);
    const allTimeRevenue = allPaidOrders.reduce((sum, o) => sum + getOrderRevenue(o), 0);

    const paidOrders = curPaidOrders.length;
    const pendingOrders = curOrders.filter((o) => o.status === "pending").length;
    const cancelledOrders = curOrders.filter((o) => o.status === "cancelled").length;
    const failedOrders = curOrders.filter((o) => o.status === "failed").length;
    const totalOrders = curOrders.length;
    const prevOrdersCount = prevPaidOrders.length;
    const prevTotalOrders = prevOrders.length;

    const conversionRate = totalOrders > 0 ? Number(((paidOrders / totalOrders) * 100).toFixed(1)) : 0;
    const prevConversionRate =
        prevTotalOrders > 0 ? Number(((prevOrdersCount / prevTotalOrders) * 100).toFixed(1)) : 0;

    // Xác định ngày đặt đầu tiên của từng khách trên toàn hệ thống (phân biệt khách mới vs khách quay lại)
    const firstOrderDateByCustomer = new Map();
    for (const o of orders) {
        if (o.status === "cancelled") continue;
        const ck = getCustomerKey(o);
        const dk = getOrderDateKey(o);
        if (!dk) continue;
        const prevFirst = firstOrderDateByCustomer.get(ck);
        if (!prevFirst || dk < prevFirst) {
            firstOrderDateByCustomer.set(ck, dk);
        }
    }

    const custMap = new Map();
    for (const o of curOrders) {
        if (o.status === "cancelled") continue;
        const ck = getCustomerKey(o);
        const firstDate = firstOrderDateByCustomer.get(ck) || getOrderDateKey(o);
        const existing = custMap.get(ck) || {
            key: ck,
            name: o.customerName || o.customerEmail || "Khách lẻ",
            email: o.customerEmail || "",
            ordersCount: 0,
            spend: 0,
            isNew: rangeCfg.isAllTime ? true : firstDate >= rangeCfg.from,
        };
        existing.ordersCount += 1;
        if (PAID_STATUSES.has(o.status)) {
            existing.spend += getOrderRevenue(o);
        }
        custMap.set(ck, existing);
    }

    const prevCustSet = new Set();
    for (const o of prevOrders) {
        if (o.status !== "cancelled") prevCustSet.add(getCustomerKey(o));
    }

    const customersInPeriod = Array.from(custMap.values());
    const newOrderCustomers = customersInPeriod.filter((c) => c.isNew).length;
    const returningCustomers = customersInPeriod.filter((c) => !c.isNew).length;

    const registeredCustomers = users.filter((u) => u.role !== "admin");
    const newRegisteredCustomers = rangeCfg.isAllTime
        ? registeredCustomers.length
        : registeredCustomers.filter((u) => {
              if (!u.createdAt) return false;
              const dk = toDateKey(new Date(u.createdAt));
              return dk >= rangeCfg.from && dk <= rangeCfg.to;
          }).length;

    const newCustomers = Math.max(newOrderCustomers, newRegisteredCustomers);
    const topCustomers = [...customersInPeriod]
        .sort((a, b) => b.spend - a.spend || b.ordersCount - a.ordersCount)
        .slice(0, 8);

    const lowStockProducts = products.filter((p) => Number(p.ton_kho ?? 0) < 20).length;

    const scopedReviews = cleanProductId
        ? reviews.filter((r) => String(r.productId || "") === cleanProductId)
        : reviews;
    const totalReviews = scopedReviews.length;
    const averageRating =
        totalReviews > 0
            ? Number((scopedReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / totalReviews).toFixed(1))
            : 0;

    const revenueSeries = buildRevenueSeries(curOrders, prevOrders, rangeCfg, now);
    const peakHours = buildPeakHours(curOrders);

    const statusBreakdown = STATUS_META.map(({ status: st, label }) => {
        const matched = curOrders.filter((o) => o.status === st);
        const count = matched.length;
        const amount = matched.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
        const percent = totalOrders > 0 ? Number(((count / totalOrders) * 100).toFixed(1)) : 0;
        return { status: st, label, count, percent, amount };
    });

    // Top sản phẩm bán chạy (tính trên đơn đã thanh toán trong kỳ; nếu đang lọc 1 SP chỉ tính đúng SP đó)
    const productStatsMap = new Map();
    const productLookup = new Map(products.map((p) => [String(p.id), p]));
    const sourceOrdersForTop = curPaidOrders.length > 0 ? curPaidOrders : allPaidOrders;

    for (const order of sourceOrdersForTop) {
        const seenInOrder = new Set();
        for (const item of order.items || []) {
            const itemId = String(item.id || item.ten || "");
            if (!itemId) continue;
            if (cleanProductId && itemId !== cleanProductId) continue;
            const dbProd = productLookup.get(itemId);
            const existing = productStatsMap.get(itemId) || {
                id: itemId,
                ten: item.ten || dbProd?.ten || itemId,
                hinh_anh: item.hinh_anh || dbProd?.hinh_anh || "",
                ton_kho: dbProd ? Number(dbProd.ton_kho ?? 0) : null,
                ordersCount: 0,
                quantitySold: 0,
                revenue: 0,
            };
            const qty = Number(item.quantity) || 0;
            const sub = Number(item.subtotal) || (Number(item.gia) || 0) * qty;
            existing.quantitySold += qty;
            existing.revenue += sub;
            if (!seenInOrder.has(itemId)) {
                existing.ordersCount += 1;
                seenInOrder.add(itemId);
            }
            productStatsMap.set(itemId, existing);
        }
    }

    const topProducts = Array.from(productStatsMap.values()).sort(
        (a, b) => b.revenue - a.revenue || b.quantitySold - a.quantitySold,
    );

    // Thanh toán & Khuyến mãi (tương đương khối Tiền cọc & Thanh toán)
    const pendingTotal = curOrders
        .filter((o) => o.status === "pending")
        .reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const discountTotal = curOrders
        .filter((o) => o.status !== "cancelled")
        .reduce((sum, o) => sum + (Number(o.discountAmount) || 0), 0);
    const promoOrdersCount = curOrders.filter((o) => o.status !== "cancelled" && Boolean(o.promoCode)).length;
    const avgOrderValue = paidOrders > 0 ? Math.round(totalRevenue / paidOrders) : 0;

    const payments = {
        paidTotal: totalRevenue,
        pendingTotal,
        discountTotal,
        avgOrderValue,
        promoOrdersCount,
        txCount: paidOrders,
    };

    // Đơn hủy & lý do hủy
    const cancelReasonMap = new Map();
    for (const o of curOrders) {
        if (o.status !== "cancelled") continue;
        const reason = String(o.cancelReason || o.statusNote || "Không ghi lý do").trim() || "Không ghi lý do";
        cancelReasonMap.set(reason, (cancelReasonMap.get(reason) || 0) + 1);
    }
    const cancellations = {
        total: cancelledOrders,
        rate: totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(1)) : 0,
        reasons: Array.from(cancelReasonMap.entries())
            .map(([reason, count]) => ({ reason, count }))
            .sort((a, b) => b.count - a.count),
    };

    const ratingBreakdown = [5, 4, 3, 2, 1].map((star) => {
        const count = scopedReviews.filter((r) => Number(r.rating) === star).length;
        const percent = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
        return { star, count, percent };
    });

    const recentOrders = [...scopedOrders]
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        .slice(0, 10)
        .map((o) => ({
            id: o.id,
            code: o.code,
            customerName: o.customerName || o.customerEmail || "Khách lẻ",
            customerEmail: o.customerEmail || "",
            totalAmount: Number(o.totalAmount) || 0,
            paidAmount: Number(o.paidAmount) || 0,
            discountAmount: Number(o.discountAmount) || 0,
            promoCode: o.promoCode || null,
            status: o.status || "pending",
            itemsCount: Array.isArray(o.items)
                ? o.items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
                : 0,
            createdAt: o.createdAt,
            paidAt: o.paidAt || null,
        }));

    const recentReviews = [...scopedReviews]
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

    const kpis = {
        totalRevenue,
        prevRevenue,
        allTimeRevenue,
        totalOrders,
        allTimeOrders: scopedOrders.length,
        paidOrders,
        pendingOrders,
        cancelledOrders,
        failedOrders,
        prevOrders: prevOrdersCount,
        prevTotalOrders,
        conversionRate,
        prevConversionRate,
        totalCustomers: registeredCustomers.length,
        activeCustomers: customersInPeriod.length,
        prevCustomers: prevCustSet.size,
        totalUsers: users.length,
        newCustomers,
        returningCustomers,
        totalProducts: products.length,
        lowStockProducts,
        totalReviews,
        averageRating,
    };

    const insights = buildInsights({ kpis, topProducts, peakHours, cancellations });

    return {
        ok: true,
        data: {
            range: rangeCfg,
            filters: {
                productId: cleanProductId,
                status: cleanStatus,
                products: products.map((p) => ({ id: String(p.id), ten: p.ten })),
            },
            kpis,
            revenueSeries,
            statusBreakdown,
            peakHours,
            topProducts,
            payments,
            topCustomers,
            cancellations,
            ratingBreakdown,
            recentOrders,
            recentReviews,
            insights,
        },
    };
}
