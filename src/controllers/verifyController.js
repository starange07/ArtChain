import path from 'path';
import { fileURLToPath } from 'url';

import pinata from '../config/pinata.js';
import { getRecordByCertId, getRecordByHash } from '../config/contract.js';
import Artwork from '../models/Artwork.js';
import { sendErrorResponse } from '../middleware/errorResponse.js';
import { matchesRecord, sha256Hex, syncMintedFromChain } from '../services/artworkService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Kết luận dựa trên bản ghi on-chain. Tên và tác giả lấy từ MongoDB sau khi đã khớp với hash on-chain. */
async function buildVerifyResponse({ record, artwork, notFoundMessage, computedHash = null }) {
    if (!record) {
        return {
            success: true,
            authentic: false,
            hashSHA256: computedHash,
            message: artwork
                ? 'This artwork is in our system but has not been recorded on the blockchain.'
                : notFoundMessage
        };
    }

    if (!artwork || !matchesRecord(artwork, record)) {
        return {
            success: true,
            authentic: false,
            mismatch: true,
            hashSHA256: computedHash,
            message: artwork
                ? 'The details in our system do not match the blockchain record. They may have been changed.'
                : `The blockchain has a record with CertID ${record.certId}, but our system has no details for it.`
        };
    }

    await syncMintedFromChain(artwork, record);
    return {
        success: true,
        authentic: true,
        message: 'This artwork is recorded on the blockchain.',
        data: {
            title: artwork.title,
            artist: artwork.artist,
            certId: record.certId,
            ownerAddress: record.ownerAddress,
            transactionHash: artwork.transactionHash,
            hashSHA256: record.imageHash,
            ipfsCid: record.ipfsCid,
            ipfsGatewayUrl: pinata.gatewayUrl(record.ipfsCid),
            metadataUrl: pinata.gatewayUrl(record.metadataCid)
        }
    };
}

class VerifyController {
    // [GET] /verify -> Giao diện trang Verify
    index(req, res) {
        res.sendFile(path.join(__dirname, '../views/verify.html'));
    }

    // [POST] /verify/api -> Tra cứu theo CertID
    async processVerifyApi(req, res) {
        try {
            const certId = typeof req.body?.certId === 'string' ? req.body.certId.trim() : '';
            if (!certId) {
                return res.status(400).json({
                    success: false,
                    message: 'Please enter a CertID.'
                });
            }

            const [record, artwork] = await Promise.all([
                getRecordByCertId(certId),
                Artwork.findOne({ certId })
            ]);
            return res.json(await buildVerifyResponse({
                record,
                artwork,
                notFoundMessage: 'No artwork was found with this CertID.'
            }));
        } catch (error) {
            return sendErrorResponse(res, error, 'VerifyController.processVerifyApi');
        }
    }

    // [POST] /verify/api/image -> Băm SHA-256 ảnh tải lên và tra cứu theo hash
    async processVerifyImageApi(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: 'Please upload an artwork image to verify.'
                });
            }

            const computedHash = sha256Hex(req.file.buffer);
            const [record, artwork] = await Promise.all([
                getRecordByHash(computedHash),
                Artwork.findOne({ imageHash: computedHash })
            ]);
            return res.json(await buildVerifyResponse({
                record,
                artwork,
                notFoundMessage: 'No artwork matches the SHA-256 hash of this image.',
                computedHash
            }));
        } catch (error) {
            return sendErrorResponse(res, error, 'VerifyController.processVerifyImageApi');
        }
    }
}

export default new VerifyController();
