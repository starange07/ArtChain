import path from 'path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'url';
import Artwork from '../models/Artwork.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const RPC_URL = process.env.RPC_URL || 'http://127.0.0.1:8545';
const ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

function normalizeHash(hash) {
    if (!hash || typeof hash !== 'string') return '';
    return hash.trim().replace(/^0x/i, '').toLowerCase();
}

async function getContractAddress() {
    try {
        const deployPath = path.resolve(__dirname, '../../deployments/localhost/ArtChain.json');
        const deployData = JSON.parse(await readFile(deployPath, 'utf-8'));
        return deployData.address ? deployData.address.toLowerCase() : null;
    } catch {
        return null;
    }
}

async function verifyTransactionOnChain(transactionHash, ownerAddress) {
    try {
        const response = await fetch(RPC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'eth_getTransactionReceipt',
                params: [transactionHash]
            })
        });

        if (!response.ok) {
            return { checked: false };
        }

        const payload = await response.json();
        const receipt = payload?.result;

        if (!receipt) {
            return {
                checked: true,
                valid: false,
                reason: 'Không tìm thấy giao dịch trên Blockchain.'
            };
        }

        if (receipt.status !== '0x1') {
            return {
                checked: true,
                valid: false,
                reason: 'Giao dịch trên Blockchain đã thất bại (reverted).'
            };
        }

        if (receipt.from && receipt.from.toLowerCase() !== ownerAddress.toLowerCase()) {
            return {
                checked: true,
                valid: false,
                reason: 'Địa chỉ ví xác nhận không khớp với người gửi giao dịch trên Blockchain.'
            };
        }

        const expectedContract = await getContractAddress();
        if (expectedContract && receipt.to && receipt.to.toLowerCase() !== expectedContract) {
            return {
                checked: true,
                valid: false,
                reason: 'Giao dịch không tương tác với Smart Contract ArtChain.'
            };
        }

        return { checked: true, valid: true };
    } catch (err) {
        console.warn('Không thể kết nối RPC để đối chiếu transaction receipt:', err.message);
        return { checked: false };
    }
}

class MintController {
    // [POST] /mint/confirm -> Cập nhật trạng thái sau khi MetaMask ký & mint thành công
    async confirmMint(req, res) {
        try {
            const { certId, imageHash, ownerAddress, transactionHash } = req.body;
            const normalizedHash = normalizeHash(imageHash);

            if ((!certId && !normalizedHash) || !ownerAddress || !transactionHash) {
                return res.status(400).json({
                    success: false,
                    message: 'Thiếu dữ liệu: Cần (certId hoặc imageHash), ownerAddress, và transactionHash.'
                });
            }

            if (!ADDRESS_REGEX.test(ownerAddress)) {
                return res.status(400).json({
                    success: false,
                    message: 'Địa chỉ ví (ownerAddress) không hợp lệ.'
                });
            }

            if (!TX_HASH_REGEX.test(transactionHash)) {
                return res.status(400).json({
                    success: false,
                    message: 'Mã giao dịch (transactionHash) không hợp lệ.'
                });
            }

            const chainCheck = await verifyTransactionOnChain(transactionHash, ownerAddress);
            if (chainCheck.checked && !chainCheck.valid) {
                return res.status(400).json({
                    success: false,
                    message: chainCheck.reason
                });
            }

            const searchQuery = certId ? { certId: certId.trim() } : { imageHash: normalizedHash };
            const existingArtwork = await Artwork.findOne(searchQuery);

            if (!existingArtwork) {
                return res.status(404).json({
                    success: false,
                    message: 'Không tìm thấy tác phẩm phù hợp trong cơ sở dữ liệu.'
                });
            }

            if (existingArtwork.status === 'MINTED') {
                if (existingArtwork.transactionHash === transactionHash) {
                    return res.status(200).json({
                        success: true,
                        message: 'Tác phẩm đã được xác nhận Mint trước đó.',
                        data: existingArtwork
                    });
                }
                return res.status(409).json({
                    success: false,
                    message: 'Tác phẩm này đã được Mint với một giao dịch khác.'
                });
            }

            existingArtwork.status = 'MINTED';
            existingArtwork.ownerAddress = ownerAddress.toLowerCase();
            existingArtwork.transactionHash = transactionHash;
            await existingArtwork.save();

            return res.status(200).json({
                success: true,
                message: 'Cập nhật trạng thái Mint thành công!',
                data: existingArtwork
            });

        } catch (error) {
            console.error('Lỗi tại MintController.confirmMint:', error);
            return res.status(500).json({
                success: false,
                message: 'Lỗi Server: ' + error.message
            });
        }
    }

    // [POST] /mint/fail -> Cập nhật trạng thái nếu người dùng hủy hoặc giao dịch thất bại
    async failMint(req, res) {
        try {
            const { certId, imageHash } = req.body;
            const normalizedHash = normalizeHash(imageHash);

            if (!certId && !normalizedHash) {
                return res.status(400).json({
                    success: false,
                    message: 'Thiếu dữ liệu: Cần certId hoặc imageHash.'
                });
            }

            const searchQuery = certId ? { certId: certId.trim() } : { imageHash: normalizedHash };
            const updatedArtwork = await Artwork.findOneAndUpdate(
                { ...searchQuery, status: { $ne: 'MINTED' } },
                { $set: { status: 'FAILED' } },
                { new: true }
            );

            if (!updatedArtwork) {
                return res.status(404).json({
                    success: false,
                    message: 'Không tìm thấy tác phẩm chưa mint phù hợp để cập nhật trạng thái.'
                });
            }

            return res.status(200).json({
                success: true,
                message: 'Đã ghi nhận trạng thái Mint thất bại.',
                data: updatedArtwork
            });
        } catch (error) {
            console.error('Lỗi tại MintController.failMint:', error);
            return res.status(500).json({
                success: false,
                message: 'Lỗi Server: ' + error.message
            });
        }
    }
}

export default new MintController();