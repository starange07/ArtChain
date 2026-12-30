document.addEventListener('DOMContentLoaded', () => {
    checkWalletConnection();

    document.addEventListener('click', (event) => {
        const connectBtn = event.target.closest('#connectBtn');
        if (connectBtn) {
            connectWallet();
        }
    });

    if (window.ethereum) {
        window.ethereum.on('accountsChanged', handleAccountsChanged);
    }
});


async function connectWallet() {
    if (typeof window.ethereum === 'undefined') {
        alert('MetaMask is not installed. Please install the MetaMask browser extension.');
        window.open('https://metamask.io/download/', '_blank');
        return;
    }

    try {
        const accounts = await window.ethereum.request({ 
            method: 'eth_requestAccounts' 
        });

        if (accounts.length > 0) {
            handleAccountsChanged(accounts);
        }
    } catch (error) {
        if (error.code === 4001) {
            console.log('The user rejected the connection request.');
        } else {
            console.error('MetaMask connection error:', error);
            alert('Could not connect to MetaMask. Please try again.');
        }
    }
}

async function checkWalletConnection() {
    if (typeof window.ethereum !== 'undefined') {
        try {
            const accounts = await window.ethereum.request({ 
                method: 'eth_accounts' 
            });
            if (accounts.length > 0) {
                handleAccountsChanged(accounts);
            }
        } catch (error) {
            console.error('Failed to check wallet status:', error);
        }
    }
}

function handleAccountsChanged(accounts) {
    const connectBtnText = document.getElementById('connectBtnText');
    const walletAddressBox = document.getElementById('walletAddressBox');
    const walletAddressText = document.getElementById('walletAddress');

    if (accounts.length === 0) {
        if (connectBtnText) connectBtnText.innerText = 'Connect MetaMask';
        if (walletAddressBox) walletAddressBox.classList.add('hidden');
    } else {
        const account = accounts[0];
        const truncatedAddress = truncateAddress(account);

        // Update nút bấm trên Navbar
        if (connectBtnText) {
            connectBtnText.innerText = truncatedAddress;
        }

        if (walletAddressBox && walletAddressText) {
            walletAddressText.innerText = truncatedAddress;
            walletAddressBox.classList.remove('hidden');
        }
    }
}

function truncateAddress(address) {
    if (!address) return '';
    return `${address.substring(0, 6)}...${address.substring(address.length - 4)}`;
}