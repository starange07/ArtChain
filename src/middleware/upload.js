import multer from 'multer';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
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
            const err = new Error('Định dạng file không hợp lệ. Chỉ chấp nhận ảnh (PNG, JPG, WEBP, GIF, SVG).');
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
            if (!err) return next();

            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({
                    success: false,
                    message: 'Kích thước file vượt quá giới hạn cho phép (tối đa 10MB).'
                });
            }

            return res.status(400).json({
                success: false,
                message: err.message || 'Lỗi tải file lên.'
            });
        });
    };
}
