import { verifyToken } from "./jwt.js";

function parseCookieToken(cookieHeader = "", name = "auth_token") {
    if (!cookieHeader) return "";
    for (const part of String(cookieHeader).split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim();
        if (key === name) {
            return decodeURIComponent(part.slice(idx + 1).trim());
        }
    }
    return "";
}

/**
 * Middleware bảo vệ route: chấp nhận header "Authorization: Bearer <token>" hoặc HttpOnly cookie "auth_token".
 * Nếu hợp lệ, gắn payload vào req.user.
 */
export function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const [scheme, headerToken] = header.split(" ");
    const bearerToken = scheme === "Bearer" && headerToken ? headerToken : "";
    const token = bearerToken || parseCookieToken(req.headers.cookie);

    if (!token) {
        return res.status(401).json({ success: false, data: null, error: "Thiếu header Authorization: Bearer <token>" });
    }

    const result = verifyToken(token);
    if (!result.valid) {
        return res.status(401).json({ success: false, data: null, error: result.error });
    }

    req.user = result.payload;
    return next();
}

/**
 * Middleware kiểm tra role, dùng sau requireAuth. Ví dụ: requireRole("admin").
 */
export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, data: null, error: "Không có quyền truy cập" });
        }
        return next();
    };
}
