import express from 'express';
import verifyController from '../controllers/verifyController.js';
import { uploadSingleArtwork } from '../middleware/upload.js';

const router = express.Router();

// View Route: [GET] /verify
router.get('/', verifyController.index);

// API Route: [POST] /verify/api (Xử lý tra cứu qua CertID)
router.post('/api', verifyController.processVerifyApi);

// API Route: [POST] /verify/api/image (Xử lý xác minh qua file ảnh gốc)
router.post('/api/image', uploadSingleArtwork('artwork'), verifyController.processVerifyImageApi);

export default router;