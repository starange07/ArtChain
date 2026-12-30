const PINATA_API = 'https://api.pinata.cloud';

function authHeaders() {
    return {
        pinata_api_key: process.env.PINATA_API_KEY || '',
        pinata_secret_api_key: process.env.PINATA_SECRET_API_KEY || ''
    };
}

async function request(endpoint, options = {}) {
    const response = await fetch(`${PINATA_API}${endpoint}`, {
        ...options,
        headers: { ...authHeaders(), ...options.headers }
    });
    if (!response.ok) {
        throw new Error(`Pinata returned error ${response.status}: ${await response.text()}`);
    }
    return response.json();
}

async function testAuthentication() {
    await request('/data/testAuthentication');
}

/** Upload một file lên IPFS, trả về CID. */
async function pinFile(buffer, fileName, mimeType) {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), fileName);
    form.append('pinataMetadata', JSON.stringify({ name: `ArtChain_${Date.now()}_${fileName}` }));
    form.append('pinataOptions', JSON.stringify({ cidVersion: 0 }));

    const result = await request('/pinning/pinFileToIPFS', { method: 'POST', body: form });
    return result.IpfsHash;
}

function gatewayUrl(cid) {
    return `https://gateway.pinata.cloud/ipfs/${cid}`;
}

export default { testAuthentication, pinFile, gatewayUrl };
