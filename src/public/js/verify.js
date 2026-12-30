const TAB_BASE = 'py-3 px-6 border-b-2 transition-all flex items-center gap-2 font-semibold';
const TAB_ACTIVE = `${TAB_BASE} text-indigo-600 border-indigo-600`;
const TAB_INACTIVE = `${TAB_BASE} text-slate-500 hover:text-indigo-600 border-transparent`;

let currentVerifyMode = 'certId';

function show(id, visible = true) {
    document.getElementById(id).classList.toggle('hidden', !visible);
}

function setText(id, value) {
    document.getElementById(id).innerText = value || 'N/A';
}

function setLink(id, url) {
    const link = document.getElementById(id);
    link.href = url;
    link.innerText = url;
}

function resetResults() {
    ['resultBox', 'authenticBadge', 'fakeBadge', 'artworkDetails', 'computedHashBox']
        .forEach((id) => show(id, false));
}

function switchVerifyMode(mode) {
    currentVerifyMode = mode;
    const byCertId = mode === 'certId';
    document.getElementById('tabCertId').className = byCertId ? TAB_ACTIVE : TAB_INACTIVE;
    document.getElementById('tabImage').className = byCertId ? TAB_INACTIVE : TAB_ACTIVE;
    show('certIdSection', byCertId);
    show('imageSection', !byCertId);
    resetResults();
}

function buildRequest() {
    if (currentVerifyMode === 'certId') {
        const certId = document.getElementById('certIdInput').value.trim();
        if (!certId) {
            alert('Please enter a CertID.');
            return null;
        }
        return {
            url: '/verify/api',
            label: 'Verifying on Blockchain...',
            options: {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ certId })
            }
        };
    }

    const file = document.getElementById('verifyImageInput').files[0];
    if (!file) {
        alert('Please choose an artwork image to verify.');
        return null;
    }
    const formData = new FormData();
    formData.append('artwork', file);
    return {
        url: '/verify/api/image',
        label: 'Hashing & Verifying Image...',
        options: { method: 'POST', body: formData }
    };
}

function showAuthentic(data) {
    setText('resTitle', data.title);
    setText('resArtist', data.artist);
    setText('resCertId', data.certId);
    setText('resOwner', data.ownerAddress);
    setText('resTxHash', data.transactionHash);
    setText('resHash', data.hashSHA256);
    setLink('resIpfs', data.ipfsGatewayUrl);
    setLink('resMetadata', data.metadataUrl);
    show('authenticBadge');
    show('artworkDetails');
}

function showNotFound({ message, hashSHA256, mismatch }) {
    document.querySelector('#fakeBadge h3').innerText = mismatch ? 'RECORD MISMATCH' : 'NO MATCHING RECORD';
    document.querySelector('#fakeBadge p').innerText = message;
    show('fakeBadge');
    if (hashSHA256) {
        setText('resComputedHash', hashSHA256);
        show('computedHashBox');
    }
}

async function handleVerifySubmit(event) {
    event.preventDefault();
    resetResults();

    const request = buildRequest();
    if (!request) return;

    const btn = document.getElementById('verifyBtn');
    const btnText = document.getElementById('verifyBtnText');
    btn.disabled = true;
    btnText.innerText = request.label;

    try {
        const response = await fetch(request.url, request.options);
        const result = await response.json();

        // Lỗi hệ thống không có nghĩa là tác phẩm không hợp lệ, nên không hiện kết quả INVALID
        if (!response.ok) {
            alert(result.message);
            return;
        }

        if (result.authentic) showAuthentic(result.data);
        else showNotFound(result);
        show('resultBox');
    } catch (error) {
        console.error('Verification error:', error);
        alert('Could not connect to the server. Please try again.');
    } finally {
        btn.disabled = false;
        btnText.innerText = 'Check registration';
    }
}

setupImagePicker({
    dropZoneId: 'verifyDropZone',
    inputId: 'verifyImageInput',
    previewId: 'verifyImagePreview',
    previewContainerId: 'verifyPreviewContainer',
    onSelect: (file) => {
        document.getElementById('verifyFileName').innerText = `${file.name} (Click to change)`;
    }
});
document.getElementById('tabCertId').addEventListener('click', () => switchVerifyMode('certId'));
document.getElementById('tabImage').addEventListener('click', () => switchVerifyMode('image'));
document.getElementById('verifyForm').addEventListener('submit', handleVerifySubmit);
