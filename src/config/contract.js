import path from 'path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'url';
import { Interface } from 'ethers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEPLOY_PATH = path.resolve(__dirname, '../../deployments/localhost/ArtChain.json');
const ARTIFACT_PATH = path.resolve(__dirname, '../../artifacts/contracts/ArtChain.sol/ArtChain.json');

export const RPC_URL = process.env.RPC_URL || 'http://127.0.0.1:8545';
const RPC_TIMEOUT_MS = 10_000;

/** Không đọc được blockchain, nên chưa thể kết luận gì về tác phẩm. */
export class BlockchainUnavailableError extends Error {
    constructor(detail) {
        super('Unable to check the blockchain right now. Make sure the Hardhat node is running and the contract is deployed.');
        this.name = 'BlockchainUnavailableError';
        this.detail = detail;
    }
}

/** Đọc địa chỉ và ABI mỗi lần gọi, để deploy lại không cần khởi động lại server. */
export async function getContractInfo() {
    const [deployData, artifactData] = await Promise.all(
        [DEPLOY_PATH, ARTIFACT_PATH].map(async (file) => JSON.parse(await readFile(file, 'utf-8')))
    );
    return { address: deployData.address, abi: artifactData.abi };
}

async function loadContract() {
    try {
        const { address, abi } = await getContractInfo();
        return { address, iface: new Interface(abi) };
    } catch (err) {
        throw new BlockchainUnavailableError(err.message);
    }
}

async function rpc(method, params) {
    let payload;
    try {
        const response = await fetch(RPC_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
            signal: AbortSignal.timeout(RPC_TIMEOUT_MS)
        });
        payload = await response.json();
    } catch (err) {
        throw new BlockchainUnavailableError(err.message);
    }

    if (payload.error) {
        throw new BlockchainUnavailableError(payload.error.message);
    }
    return payload.result;
}

async function readContract(functionName, args) {
    const { address, iface } = await loadContract();
    const data = iface.encodeFunctionData(functionName, args);
    const result = await rpc('eth_call', [{ to: address, data }, 'latest']);

    // Địa chỉ không có contract (ví dụ node vừa khởi động lại) trả về "0x"
    if (result === '0x') {
        throw new BlockchainUnavailableError(`Không có contract tại ${address}`);
    }
    return iface.decodeFunctionResult(functionName, result)[0];
}

/** Chain ID của mạng mà server đang đọc, dạng hex như MetaMask dùng. */
export async function getChainId() {
    return rpc('eth_chainId', []);
}

function toRecord({ certId, hashSHA256, ipfsCid, metadataHash, metadataCid, owner }) {
    return {
        certId,
        imageHash: hashSHA256.slice(2).toLowerCase(),
        ipfsCid,
        metadataHash: metadataHash.slice(2).toLowerCase(),
        metadataCid,
        ownerAddress: owner.toLowerCase()
    };
}

/** Bản ghi on-chain theo SHA-256 (hex không có 0x), hoặc null nếu chưa đăng ký. */
export async function getRecordByHash(imageHash) {
    const hash = `0x${imageHash}`;
    if (!(await readContract('isArtworkRegistered', [hash]))) return null;
    return toRecord(await readContract('verifyArtwork', [hash]));
}

/** Bản ghi on-chain theo CertID, hoặc null nếu CertID không tồn tại. */
export async function getRecordByCertId(certId) {
    try {
        return toRecord(await readContract('getArtworkByCertId', [certId]));
    } catch (err) {
        if (err.detail?.includes('Cert ID invalid')) return null;
        throw err;
    }
}

/** Mã giao dịch đã đăng ký hash này, hoặc null. */
export async function findRegistrationTx(imageHash) {
    const { address, iface } = await loadContract();
    const logs = await rpc('eth_getLogs', [{
        address,
        fromBlock: '0x0',
        toBlock: 'latest',
        topics: iface.encodeFilterTopics('ArtworkRegistered', [null, `0x${imageHash}`])
    }]);
    return logs[0]?.transactionHash ?? null;
}

/** Các lượt đăng ký mà contract ArtChain đã phát ra trong một giao dịch, hoặc null nếu chưa có trong block. */
export async function getRegistrationsFromTx(transactionHash) {
    const { address, iface } = await loadContract();
    const receipt = await rpc('eth_getTransactionReceipt', [transactionHash]);
    if (!receipt) return null;
    if (receipt.status !== '0x1') return [];

    return receipt.logs
        .filter((log) => log.address.toLowerCase() === address.toLowerCase())
        .map((log) => iface.parseLog(log))
        .filter((event) => event?.name === 'ArtworkRegistered')
        .map((event) => toRecord(event.args));
}
