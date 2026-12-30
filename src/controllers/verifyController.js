import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import Artwork from '../models/Artwork.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildVerifyResponse(artwork, notFoundMessage, computedHash = null) {
    const isMinted = artwork && artwork.status && artwork.status.toUpperCase() === 'MINTED';

    if (!isMinted) {
        let failMessage = notFoundMessage;
        if (artwork) {
            failMessage = `Tác phẩm tồn tại trên hệ thống nhưng chưa được mint thành công trên Blockchain (Trạng thái: ${artwork.status}).`;
        }

        return {
            success: true,
            authentic: false,
            hashSHA256: computedHash,
            message: failMessage
        };
    }

    return {
        success: true,
        authentic: true,
        message: 'Tác phẩm hợp lệ và đã được mint thành công.',
        data: {
            title: artwork.title,
            certId: artwork.certId,
            artist: artwork.artist || 'N/A',
            ownerAddress: artwork.ownerAddress || 'N/A',
            transactionHash: artwork.transactionHash || null,
            hashSHA256: artwork.imageHash,
            ipfsCid: artwork.ipfsCid,
            ipfsGatewayUrl: artwork.imageUrl || `https://gateway.pinata.cloud/ipfs/${artwork.ipfsCid}`,
            status: artwork.status
        }
    };
}

class VerifyController {
    // [GET] /verify -> Giao diện trang Verify
    index(req, res) {
        res.sendFile(path.join(__dirname, '../views/verify.html'));
    }

    // [POST] /verify/api -> Kiểm tra CertID + Trạng thái Minted
    async processVerifyApi(req, res) {
        try {
            const { certId, query } = req.body;
            const searchCertId = (certId || query || '').trim();

            if (!searchCertId) {
                return res.status(400).json({ 
                    success: false,
                    authentic: false, 
                    message: 'Vui lòng nhập mã CertID để tra cứu tác phẩm.' 
                });
            }

            const artwork = await Artwork.findOne({ certId: searchCertId });
            return res.json(buildVerifyResponse(artwork, 'Mã CertID không tồn tại trên hệ thống.'));

        } catch (error) {
            console.error('Lỗi chi tiết tại verifyController.processVerifyApi:', error);
            return res.status(500).json({ 
                success: false,
                authentic: false, 
                message: 'Lỗi Server: ' + error.message 
            });
        }
    }

    // [POST] /verify/api/image -> Băm SHA-256 ảnh tải lên và đối chiếu trong DB
    async processVerifyImageApi(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    authentic: false,
                    message: 'Vui lòng tải lên file ảnh tác phẩm để xác minh.'
                });
            }

            const hashSHA256 = crypto
                .createHash('sha256')
                .update(req.file.buffer)
                .digest('hex')
                .toLowerCase();

            const artwork = await Artwork.findOne({ imageHash: hashSHA256 });
            return res.json(
                buildVerifyResponse(
                    artwork,
                    'Không tìm thấy tác phẩm trùng khớp với mã băm SHA-256 của ảnh này.',
                    hashSHA256
                )
            );
        } catch (error) {
            console.error('Lỗi chi tiết tại verifyController.processVerifyImageApi:', error);
            return res.status(500).json({
                success: false,
                authentic: false,
                message: 'Lỗi Server: ' + error.message
            });
        }
    }
}

export default new VerifyController();