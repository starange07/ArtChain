import path from 'path';
import { fileURLToPath } from 'url';

import { getChainId, getContractInfo, RPC_URL } from '../config/contract.js';
import registerRoute from './register.js';
import mintRoute from './mint.js';
import verifyRoute from './verify.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function route(app) {
    // Luồng Register: 
    // GET  /register     -> Render giao diện
    // POST /register/api -> Upload IPFS & Lưu DB PENDING
    app.use('/register', registerRoute);

    // Luồng Mint:
    // POST /mint/confirm -> Cập nhật DB MINTED
    app.use('/mint', mintRoute);

    app.get('/api/contract-info', async (req, res) => {
        try {
            const [contract, chainId] = await Promise.all([getContractInfo(), getChainId()]);
            res.json({ ...contract, chainId, rpcUrl: RPC_URL });
        } catch (err) {
            console.error("Không thể đọc contract info:", err);
            res.status(500).json({ error: "Contract configuration error" });
        }
    });

    app.use('/verify', verifyRoute);

    // Trang chủ
    app.get('/', (req, res) => {
        res.sendFile(path.join(__dirname, '../views/index.html'));
    });

}

export default route;