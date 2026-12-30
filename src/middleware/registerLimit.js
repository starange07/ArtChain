import { rateLimit } from 'express-rate-limit';

/** Mỗi lần đăng ký tốn dung lượng Pinata, nên giới hạn số lần theo địa chỉ IP. */
export const registerLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many registrations. Please try again in 15 minutes.' }
});
