import express from 'express';

import registerController from '../controllers/registerController.js';
import { uploadSingleArtwork } from '../middleware/upload.js';

const router = express.Router();

// View Route
router.get('/', registerController.index);

// API Route
router.post('/api', uploadSingleArtwork('artwork'), registerController.processRegisterApi);


export default router;