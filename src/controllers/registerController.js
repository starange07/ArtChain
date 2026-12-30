import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';

import pinata from '../config/pinata.js';
import Artwork from '../models/Artwork.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function generateCertId() {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `CERT-${Date.now()}-${suffix}`;
}

class RegisterController {
    // [GET] /register -> Trả về giao diện trang Register
    index(req, res) {
        res.sendFile(path.join(__dirname, '../views/register.html'));
    }

    // [POST] /register/api -> Xử lý upload ảnh, băm SHA-256 và push lên IPFS Pinata
    async processRegisterApi(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'Vui lòng tải lên file ảnh tác phẩm.'
                });
            }

            const title = (req.body.title || '').trim();
            const description = (req.body.description || '').trim();
            const artist = (req.body.artist || '').trim() || 'Anonymous';

            if (!title) {
                return res.status(400).json({
                    success: false,
                    message: 'Vui lòng nhập tên tác phẩm (Artwork Title).'
                });
            }

            const fileBuffer = req.file.buffer;
            const fileName = req.file.originalname;

            // 1. Băm mã SHA-256 (chuẩn hóa lowercase không có 0x)
            const hashSHA256 = crypto
                .createHash('sha256')
                .update(fileBuffer)
                .digest('hex')
                .toLowerCase();

            const existingArtwork = await Artwork.findOne({ imageHash: hashSHA256 });
            if (existingArtwork && existingArtwork.status === 'MINTED') {
                return res.status(400).json({
                    success: false,
                    message: 'Tác phẩm này (Hash SHA-256) đã được đăng ký và mint trên hệ thống!'
                });
            }

            // 2. Upload file lên Pinata IPFS (tái sử dụng CID nếu bản ghi PENDING/FAILED trước đó đã upload)
            let ipfsCid = existingArtwork?.ipfsCid;
            if (!ipfsCid) {
                const stream = Readable.from(fileBuffer);
                stream.path = fileName;

                const options = {
                    pinataMetadata: { name: `ArtChain_${Date.now()}_${fileName}` },
                    pinataOptions: { cidVersion: 0 }
                };

                const pinataResult = await pinata.pinFileToIPFS(stream, options);
                ipfsCid = pinataResult.IpfsHash;
            }

            const ipfsGatewayUrl = `https://gateway.pinata.cloud/ipfs/${ipfsCid}`;
            const certId = existingArtwork?.certId || generateCertId();

            if (existingArtwork) {
                // Cập nhật lại bản ghi PENDING/FAILED để người dùng có thể mint lại sau khi hủy/lỗi MetaMask
                existingArtwork.certId = certId;
                existingArtwork.title = title;
                existingArtwork.description = description;
                existingArtwork.artist = artist;
                existingArtwork.ipfsCid = ipfsCid;
                existingArtwork.imageUrl = ipfsGatewayUrl;
                existingArtwork.status = 'PENDING';
                existingArtwork.ownerAddress = undefined;
                existingArtwork.transactionHash = null;
                await existingArtwork.save();
            } else {
                const newArtwork = new Artwork({
                    certId,
                    title,
                    description,
                    artist,
                    imageUrl: ipfsGatewayUrl,
                    ipfsCid,
                    imageHash: hashSHA256,
                    status: 'PENDING'
                });
                await newArtwork.save();
            }

            // 3. Trả về JSON cho Frontend
            return res.json({
                success: true,
                certId,
                hashSHA256,
                ipfsCid,
                ipfsGatewayUrl
            });
        } catch (error) {
            console.error('Lỗi chi tiết tại registerController:', error);

            return res.status(500).json({
                success: false,
                message: 'Lỗi Server: ' + error.message
            });
        }
    }
}

export default new RegisterController();