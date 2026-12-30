import multer from 'multer';
import { detectImageType } from './imageType.js';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const INVALID_TYPE_MESSAGE = 'Unsupported file type. Please upload an image (PNG, JPG, WEBP, GIF, SVG).';
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/svg+xml'
]);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
            const err = new Error(INVALID_TYPE_MESSAGE);
            err.code = 'INVALID_FILE_TYPE';
            return cb(err, false);
        }
        cb(null, true);
    }
});

/**
 * Middleware bọc multer.single để trả về JSON lỗi rõ ràng khi vượt quá dung lượng hoặc sai định dạng.
 */
export function uploadSingleArtwork(fieldName = 'artwork') {
    const middleware = upload.single(fieldName);
    return (req, res, next) => {
        middleware(req, res, (err) => {
            if (!err) {
                // Loại file do trình duyệt khai báo có thể sai, nên xác định lại từ nội dung
                if (req.file) {
                    const type = detectImageType(req.file.buffer);
                    if (!type) return res.status(400).json({ success: false, message: INVALID_TYPE_MESSAGE });
                    req.file.mimetype = type;
                }
                return next();
            }

            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({
                    success: false,
                    message: 'The file is too large. The maximum size is 10MB.'
                });
            }

            return res.status(400).json({
                success: false,
                message: err.message || 'File upload failed.'
            });
        });
    };
}
