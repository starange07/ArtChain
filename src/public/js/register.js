const MINT_BUTTON_BASE = 'w-full py-3.5 px-6 rounded-xl font-bold text-sm text-white transition-all flex items-center justify-center space-x-2';
const UNKNOWN_CHAIN_CODE = 4902; // MetaMask chưa có mạng này
const TOKEN_KEY_PREFIX = 'artchain:registration:';

const mintBtn = document.getElementById('mintBtn');

let registration = null;         // Kết quả bước 1: { certId, hashSHA256, ipfsCid, metadataHash, metadataCid, registrationToken }
let unconfirmedTxHash = null;    // Giao dịch đã gửi lên Blockchain nhưng server chưa ghi nhận

async function loadContractInfo() {
    const response = await fetch('/api/contract-info');
    if (!response.ok) {
        throw new Error('Could not load the smart contract. Make sure it has been deployed.');
    }
    return response.json();
}

async function postJson(url, body) {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
        throw Object.assign(new Error(result.message || 'Server error'), { status: response.status });
    }
    return result;
}

async function sha256Hex(file) {
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Token cho phép trình duyệt này sửa lại bản ghi của mình khi chưa mint
async function getSavedToken(file) {
    if (!window.crypto?.subtle) return null; // Chỉ có trên localhost hoặc HTTPS
    return localStorage.getItem(TOKEN_KEY_PREFIX + await sha256Hex(file));
}

function setMintButton(label, { disabled = false, color = 'bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/20' } = {}) {
    mintBtn.disabled = disabled;
    mintBtn.className = `${MINT_BUTTON_BASE} ${color}`;
    mintBtn.innerText = label;
}

function resetMintButton() {
    setMintButton('2. Record provenance on-chain');
}

function showRegistration(result) {
    document.getElementById('resCertId').innerText = result.certId;
    document.getElementById('resHash').innerText = result.hashSHA256;
    document.getElementById('resUri').innerText = result.ipfsGatewayUrl;
    document.getElementById('resMetadata').innerText = result.metadataUrl;
    document.getElementById('resultBox').classList.remove('hidden');
}

// Bước 1: băm ảnh và upload lên IPFS
async function handleRegisterSubmit(event) {
    event.preventDefault();

    const file = document.getElementById('imageInput').files[0];
    if (!file) {
        alert('Please choose an artwork image.');
        return;
    }

    const submitBtn = document.getElementById('submitBtn');
    const btnText = document.getElementById('btnText');
    const formData = new FormData(event.target);
    submitBtn.disabled = true;
    mintBtn.disabled = true;
    btnText.innerText = 'Processing & Uploading to Pinata IPFS...';

    try {
        const savedToken = await getSavedToken(file);
        if (savedToken) formData.append('registrationToken', savedToken);

        const response = await fetch('/register/api', { method: 'POST', body: formData });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Server error');

        localStorage.setItem(TOKEN_KEY_PREFIX + result.hashSHA256, result.registrationToken);
        registration = result;
        unconfirmedTxHash = null;
        showRegistration(result);
        resetMintButton();
    } catch (error) {
        console.error('Upload error:', error);
        alert('Upload failed: ' + error.message);
        mintBtn.disabled = false;
    } finally {
        submitBtn.disabled = false;
        btnText.innerText = '1. Hash image & Upload to IPFS';
    }
}

function isUserRejection(error) {
    return error?.code === 4001 || error?.code === 'ACTION_REJECTED' || error?.info?.error?.code === 4001;
}

async function markMintFailed({ certId, registrationToken }) {
    try {
        await postJson('/mint/fail', { certId, registrationToken });
    } catch (error) {
        console.error('Failed to save the failed attempt:', error);
    }
}

// Chuyển MetaMask sang mạng của contract. Gửi nhầm mạng vẫn tốn phí mà không ghi được tác phẩm.
async function ensureCorrectNetwork({ chainId, rpcUrl }) {
    const isCorrect = async () =>
        Number(await window.ethereum.request({ method: 'eth_chainId' })) === Number(chainId);
    if (await isCorrect()) return;

    setMintButton('Switch network in wallet...', { disabled: true });
    try {
        await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (error) {
        const code = error?.data?.originalError?.code ?? error?.code;
        if (code !== UNKNOWN_CHAIN_CODE) throw error;
        await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
                chainId,
                chainName: 'Hardhat Local',
                rpcUrls: [rpcUrl],
                nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }
            }]
        });
    }

    if (!(await isCorrect())) {
        throw new Error(`Please switch MetaMask to the Hardhat network (chain ID ${Number(chainId)}).`);
    }
}

// Gửi giao dịch và chờ vào block. Trả về mã giao dịch đã thành công.
async function sendRegistration({ certId, hashSHA256, ipfsCid, metadataHash, metadataCid }) {
    const info = await loadContractInfo();

    setMintButton('Connecting Wallet...', { disabled: true });
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    handleAccountsChanged(accounts);
    await ensureCorrectNetwork(info);

    setMintButton('Confirm transaction in wallet...', { disabled: true });
    const provider = new ethers.BrowserProvider(window.ethereum);
    if (await provider.getCode(info.address) === '0x') {
        throw new Error('The contract was not found on this network. Check the RPC URL of the network in MetaMask.');
    }
    const contract = new ethers.Contract(info.address, info.abi, await provider.getSigner());
    const tx = await contract.registerArtwork(
        certId, `0x${hashSHA256}`, ipfsCid, `0x${metadataHash}`, metadataCid
    );
    unconfirmedTxHash = tx.hash;

    setMintButton('Recording on Blockchain (Pending)...', { disabled: true });
    try {
        await tx.wait();
    } catch (error) {
        // Người dùng tăng phí gas trong MetaMask: giao dịch thay thế có mã khác
        if (error.code === 'TRANSACTION_REPLACED' && !error.cancelled) {
            unconfirmedTxHash = error.receipt.hash;
            return;
        }
        // Giao dịch bị hủy hoặc revert: chắc chắn không được ghi. Lỗi khác thì chưa rõ, giữ lại mã.
        if (error.code === 'TRANSACTION_REPLACED' || error.code === 'CALL_EXCEPTION') {
            unconfirmedTxHash = null;
        }
        throw error;
    }
}

// Bước 2: ghi lên Blockchain, rồi báo server đối chiếu
async function handleMintClick() {
    if (!registration) {
        alert('Please complete step 1 (Hash image & Upload to IPFS) first.');
        return;
    }
    if (typeof window.ethereum === 'undefined') {
        alert('MetaMask is not installed. Please install the MetaMask browser extension.');
        return;
    }
    if (!window.ethers) {
        alert('The Ethers.js library did not load. Please refresh the page and try again.');
        return;
    }

    const current = registration;
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = true;

    try {
        // Nếu giao dịch trước đã gửi, chỉ xác nhận lại với server, không gửi giao dịch mới
        if (!unconfirmedTxHash) await sendRegistration(current);

        setMintButton('Confirming with server...', { disabled: true });
        await postJson('/mint/confirm', { certId: current.certId, transactionHash: unconfirmedTxHash });

        unconfirmedTxHash = null;
        setMintButton('Recorded successfully!', { disabled: true, color: 'bg-slate-500 cursor-not-allowed' });
    } catch (error) {
        console.error('Minting Error:', error);
        const reason = error.reason || error.shortMessage || error.message || 'Transaction failed';

        // Server đã xem giao dịch và từ chối: xác nhận lại cũng vô ích, phải gửi giao dịch mới
        if (error.status === 400) unconfirmedTxHash = null;

        if (unconfirmedTxHash) {
            setMintButton('Retry confirmation');
            alert('The transaction was sent, but the server could not confirm it: ' + reason
                + '\nClick "Retry confirmation" to try again. You do not need to sign a new transaction.');
            return;
        }

        await markMintFailed(current);
        resetMintButton();
        alert(isUserRejection(error)
            ? 'You rejected the request in MetaMask. You can try again.'
            : 'Could not record the artwork: ' + reason);
    } finally {
        submitBtn.disabled = false;
    }
}

setupImagePicker({
    dropZoneId: 'imageDropZone',
    inputId: 'imageInput',
    previewId: 'imagePreview',
    previewContainerId: 'previewContainer'
});
// Trình duyệt hiện thông báo mặc định theo ngôn ngữ máy, nên tự đặt để giao diện luôn là tiếng Anh
const titleInput = document.getElementById('title');
titleInput.addEventListener('invalid', () => titleInput.setCustomValidity('Please enter an artwork title.'));
titleInput.addEventListener('input', () => titleInput.setCustomValidity(''));
document.getElementById('uploadForm').addEventListener('submit', handleRegisterSubmit);
mintBtn.addEventListener('click', handleMintClick);
