import { BlockchainUnavailableError } from '../config/contract.js';

/** Trả lỗi JSON thống nhất cho các controller. */
export function sendErrorResponse(res, error, location) {
    if (error instanceof BlockchainUnavailableError) {
        console.warn(`Không đọc được Blockchain tại ${location}:`, error.detail);
        return res.status(503).json({ success: false, message: error.message });
    }

    console.error(`Lỗi tại ${location}:`, error);
    return res.status(500).json({ success: false, message: 'Something went wrong on the server. Please try again.' });
}
