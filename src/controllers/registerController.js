import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

import pinata from '../config/pinata.js';
import { getRecordByHash } from '../config/contract.js';
import Artwork from '../models/Artwork.js';
import { sendErrorResponse } from '../middleware/errorResponse.js';
import {
    buildMetadataJson,
    createRegistrationToken,
    isRegistrationToken,
    matchesRecord,
    sha256Hex,
    syncMintedFromChain
} from '../services/artworkService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Trong thời gian này, chỉ trình duyệt đã đăng ký mới được sửa bản ghi chưa mint.
// Hết thời gian, người có file gốc được đăng ký lại, để mất token không làm kẹt tác phẩm.
const RESERVATION_MS = 30 * 60 * 1000;

const MONGO_DUPLICATE_KEY = 11000;

function generateCertId() {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `CERT-${Date.now()}-${suffix}`;
}

function isReserved(artwork) {
    return artwork.status !== 'MINTED'
        && Boolean(artwork.registrationTokenHash)
        && Date.now() - artwork.updatedAt.getTime() < RESERVATION_MS;
}

function sendAlreadyRegistered(res, certId) {
    return res.status(409).json({
        success: false,
        message: `This artwork is already recorded on the blockchain with CertID ${certId}.`
    });
}

function sendReserved(res) {
    return res.status(409).json({
        success: false,
        message: 'This artwork is being registered in another browser. Please try again in 30 minutes.'
    });
}

class RegisterController {
    // [GET] /register -> Trả về giao diện trang Register
    index(req, res) {
        res.sendFile(path.join(__dirname, '../views/register.html'));
    }

    // [POST] /register/api -> Băm SHA-256, đưa ảnh và metadata lên IPFS, lưu bản ghi PENDING
    async processRegisterApi(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'Please upload an artwork image.'
                });
            }

            const title = String(req.body.title || '').trim();
            const description = String(req.body.description || '').trim();
            const artist = String(req.body.artist || '').trim() || 'Anonymous';

            if (!title) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter an artwork title.'
                });
            }

            // 1. Băm SHA-256 (lowercase, không có 0x) và kiểm tra đã đăng ký on-chain chưa
            const imageHash = sha256Hex(req.file.buffer);
            const existing = await Artwork.findOne({ imageHash }).select('+registrationTokenHash');
            const record = await getRecordByHash(imageHash);

            if (record) {
                if (existing && matchesRecord(existing, record)) {
                    await syncMintedFromChain(existing, record);
                }
                return sendAlreadyRegistered(res, record.certId);
            }

            const sentToken = req.body.registrationToken;
            const ownsExisting = Boolean(existing) && isRegistrationToken(existing, sentToken);
            if (existing && !ownsExisting && isReserved(existing)) {
                return sendReserved(res);
            }

            // 2. Upload lên IPFS, dùng lại CID đã có nếu nội dung không đổi
            const artwork = existing || new Artwork({ certId: generateCertId(), imageHash });
            const ipfsCid = artwork.ipfsCid
                || await pinata.pinFile(req.file.buffer, req.file.originalname, req.file.mimetype);

            const metadataJson = buildMetadataJson({
                title, description, artist, ipfsCid, certId: artwork.certId, imageHash
            });
            const metadataHash = sha256Hex(metadataJson);
            const metadataCid = artwork.metadataHash === metadataHash
                ? artwork.metadataCid
                : await pinata.pinFile(
                    Buffer.from(metadataJson),
                    `${artwork.certId}_metadata.json`,
                    'application/json'
                );

            // 3. Lưu bản ghi PENDING, để người dùng có thể mint lại sau khi hủy hoặc lỗi MetaMask
            const registrationToken = ownsExisting ? sentToken : createRegistrationToken();
            artwork.set({
                title,
                description,
                artist,
                ipfsCid,
                imageUrl: pinata.gatewayUrl(ipfsCid),
                metadataCid,
                metadataHash,
                status: 'PENDING',
                ownerAddress: undefined,
                transactionHash: null,
                registrationTokenHash: sha256Hex(registrationToken)
            });
            await artwork.save();

            // 4. Trả về JSON cho Frontend
            return res.json({
                success: true,
                certId: artwork.certId,
                hashSHA256: imageHash,
                ipfsCid,
                ipfsGatewayUrl: artwork.imageUrl,
                metadataHash,
                metadataCid,
                metadataUrl: pinata.gatewayUrl(metadataCid),
                registrationToken
            });
        } catch (error) {
            // Hai người gửi cùng một ảnh cùng lúc: người lưu trước giữ quyền đăng ký
            if (error.code === MONGO_DUPLICATE_KEY) return sendReserved(res);
            return sendErrorResponse(res, error, 'RegisterController.processRegisterApi');
        }
    }
}

export default new RegisterController();
