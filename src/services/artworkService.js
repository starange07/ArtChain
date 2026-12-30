import crypto from 'crypto';
import { findRegistrationTx } from '../config/contract.js';

export function sha256Hex(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Nội dung file metadata trên IPFS. Hash của chuỗi này được ghi on-chain, nên không đổi
 * thứ tự hay tên các trường: tác phẩm đã đăng ký sẽ không còn khớp.
 */
export function buildMetadataJson({ title, description, artist, ipfsCid, certId, imageHash }) {
    return JSON.stringify({
        name: title,
        description,
        artist,
        image: `ipfs://${ipfsCid}`,
        certId,
        sha256: imageHash
    });
}

/**
 * Bản ghi MongoDB có đúng là nội dung đã ghi on-chain không. Hash metadata được tính lại từ
 * tên, tác giả và mô tả đang lưu, nên sửa các trường đó trong MongoDB sẽ bị phát hiện.
 */
export function matchesRecord(artwork, record) {
    return artwork.certId === record.certId
        && artwork.imageHash === record.imageHash
        && artwork.ipfsCid === record.ipfsCid
        && artwork.metadataCid === record.metadataCid
        && sha256Hex(buildMetadataJson(artwork)) === record.metadataHash;
}

/**
 * Blockchain là nguồn đúng: nếu tác phẩm đã được đăng ký on-chain mà MongoDB chưa ghi nhận
 * (ví dụ người dùng đóng tab sau khi ký giao dịch), cập nhật MongoDB theo blockchain.
 */
export async function syncMintedFromChain(artwork, record, transactionHash = null) {
    const upToDate = artwork.status === 'MINTED'
        && artwork.ownerAddress === record.ownerAddress
        && artwork.transactionHash
        && (!transactionHash || artwork.transactionHash === transactionHash);
    if (upToDate) return artwork;

    artwork.status = 'MINTED';
    artwork.ownerAddress = record.ownerAddress;
    artwork.transactionHash = transactionHash || await findRegistrationTx(record.imageHash);
    return artwork.save();
}

export function createRegistrationToken() {
    return crypto.randomBytes(32).toString('hex');
}

/** Chỉ trình duyệt đã đăng ký tác phẩm mới giữ token này. MongoDB chỉ lưu bản băm. */
export function isRegistrationToken(artwork, token) {
    if (!artwork.registrationTokenHash || typeof token !== 'string') return false;
    return crypto.timingSafeEqual(
        Buffer.from(artwork.registrationTokenHash, 'hex'),
        Buffer.from(sha256Hex(token), 'hex')
    );
}
