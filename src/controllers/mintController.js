import Artwork from '../models/Artwork.js';
import { getRecordByHash, getRegistrationsFromTx } from '../config/contract.js';
import { sendErrorResponse } from '../middleware/errorResponse.js';
import { isRegistrationToken, matchesRecord, syncMintedFromChain } from '../services/artworkService.js';

const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

function readCertId(body) {
    return typeof body?.certId === 'string' ? body.certId.trim() : '';
}

function toStatusData({ certId, status, ownerAddress, transactionHash }) {
    return { certId, status, ownerAddress, transactionHash };
}

class MintController {
    // [POST] /mint/confirm -> Ghi nhận MINTED sau khi đối chiếu giao dịch với Smart Contract
    async confirmMint(req, res) {
        try {
            const certId = readCertId(req.body);
            const transactionHash = req.body?.transactionHash;

            if (!certId || typeof transactionHash !== 'string' || !TX_HASH_REGEX.test(transactionHash)) {
                return res.status(400).json({
                    success: false,
                    message: 'A valid certId and transactionHash are required.'
                });
            }

            const artwork = await Artwork.findOne({ certId });
            if (!artwork) {
                return res.status(404).json({
                    success: false,
                    message: 'Artwork not found.'
                });
            }

            // Giao dịch phải đăng ký đúng toàn bộ thông tin của tác phẩm này trên contract ArtChain
            const registrations = await getRegistrationsFromTx(transactionHash);
            if (!registrations) {
                return res.status(409).json({
                    success: false,
                    message: 'This transaction is not on the blockchain yet.'
                });
            }

            const record = registrations.find((item) => matchesRecord(artwork, item));
            if (!record) {
                return res.status(400).json({
                    success: false,
                    message: 'This transaction did not record the artwork on the ArtChain smart contract.'
                });
            }

            await syncMintedFromChain(artwork, record, transactionHash.toLowerCase());
            return res.json({
                success: true,
                message: 'The on-chain record was confirmed.',
                data: toStatusData(artwork)
            });
        } catch (error) {
            return sendErrorResponse(res, error, 'MintController.confirmMint');
        }
    }

    // [POST] /mint/fail -> Ghi nhận người dùng hủy hoặc giao dịch thất bại
    async failMint(req, res) {
        try {
            const certId = readCertId(req.body);
            if (!certId) {
                return res.status(400).json({ success: false, message: 'A certId is required.' });
            }

            const artwork = await Artwork.findOne({ certId }).select('+registrationTokenHash');
            if (!artwork) {
                return res.status(404).json({
                    success: false,
                    message: 'Artwork not found.'
                });
            }

            if (!isRegistrationToken(artwork, req.body.registrationToken)) {
                return res.status(403).json({
                    success: false,
                    message: 'You do not have permission to change this artwork.'
                });
            }

            // Không đánh dấu thất bại nếu thực tế đã đăng ký thành công trên Blockchain
            const record = await getRecordByHash(artwork.imageHash);
            if (record && matchesRecord(artwork, record)) {
                await syncMintedFromChain(artwork, record);
                return res.json({
                    success: true,
                    message: 'This artwork is already recorded on the blockchain.',
                    data: toStatusData(artwork)
                });
            }

            artwork.status = 'FAILED';
            await artwork.save();
            return res.json({
                success: true,
                message: 'The failed attempt was saved.',
                data: toStatusData(artwork)
            });
        } catch (error) {
            return sendErrorResponse(res, error, 'MintController.failMint');
        }
    }
}

export default new MintController();
