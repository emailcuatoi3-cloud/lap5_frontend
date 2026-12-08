import { Router } from "express";
import { createReview, deleteReviewById, listReviews } from "./reviewStore.js";

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data, error: null });
const fail = (res, status, error) => res.status(status).json({ success: false, data: null, error });

export function createReviewRouter() {
    const router = Router();

    // GET /api/reviews?productId=...
    router.get("/reviews", (req, res, next) => {
        try {
            const productId = typeof req.query.productId === "string" ? req.query.productId : "";
            const reviews = listReviews({ productId });
            return ok(res, reviews);
        } catch (err) {
            return next(err);
        }
    });

    // POST /api/reviews
    router.post("/reviews", async (req, res, next) => {
        try {
            const result = await createReview(req.body || {});
            if (!result.ok) {
                return fail(res, 400, result.error);
            }
            return ok(res, result.review, 201);
        } catch (err) {
            return next(err);
        }
    });

    // DELETE /api/reviews/:id
    router.delete("/reviews/:id", async (req, res, next) => {
        try {
            const result = await deleteReviewById(req.params.id);
            if (!result.found) {
                return fail(res, 404, "Không tìm thấy đánh giá");
            }
            return ok(res, { id: result.deleted.id });
        } catch (err) {
            return next(err);
        }
    });

    return router;
}

export const reviewRouter = createReviewRouter();
