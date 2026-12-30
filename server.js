import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import 'dotenv/config';

import db from './src/config/db/index.js';
import pinata from './src/config/pinata.js';
import route from './src/routes/index.js';

// Cấu hình __dirname cho ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


const app = express();

// Database connection
db.connect();

// Middleware xử lý dữ liệu
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serves static files
app.use('/artifacts', express.static(path.join(__dirname, 'artifacts'))); 
app.use('/deployments', express.static(path.join(__dirname, 'deployments')));
app.use(express.static(path.join(__dirname, 'src/public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/views', express.static(path.join(__dirname, 'src/views')));

route(app);

// Check pinata connection
pinata.testAuthentication().then(() => {
    console.log("Pinata successfully connected!");
}).catch((err) => {
    console.log("Pinata connection failed:", err.message);
});

// Khởi chạy Server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});