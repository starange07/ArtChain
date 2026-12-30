# ArtChain

**Blockchain-based digital artwork provenance**

ArtChain is a web application that creates a verifiable provenance record for digital artwork using SHA-256 hashing, IPFS, and blockchain.

## Features

* Upload artwork and metadata
* Generate a SHA-256 hash as the artwork's digital fingerprint
* Store artwork and metadata on IPFS via Pinata
* Register artwork provenance on a Solidity smart contract
* Connect to the blockchain using **MetaMask**
* Verify artwork records against the smart contract using **CertID** or the **original image file**

## Tech Stack

* **Frontend:** HTML, CSS, JavaScript, Tailwind CSS
* **Backend:** Node.js, Express
* **Database:** MongoDB
* **Blockchain:** Solidity, Hardhat
* **Web3:** ethers.js, MetaMask
* **Storage:** IPFS / Pinata
* **Hashing:** SHA-256

## Current Limitations

* Blockchain runs **only on a local Hardhat network**.
* Wallet connection currently supports **MetaMask only**.
* Image verification matches the **exact original file**. A resized, cropped or re-encoded copy has a different hash and will not match.
* Title, artist and description are stored in MongoDB and in a metadata file on IPFS. The smart contract stores the SHA-256 hash and CID of both the image and the metadata file, so a changed title or artist is reported as a mismatch.
* A record proves who registered a file first, not who created it.
* The system provides a provenance record; it does not establish legal copyright ownership.

## Basic Flow

```text
Upload Artwork
      ↓
SHA-256 Hash
      ↓
IPFS + MongoDB
      ↓
Smart Contract
      ↓
Local Hardhat Blockchain
      ↓
Verify by CertID or image
```

## Run Locally

You need Node.js 22 or later, a running MongoDB server, a Pinata account and MetaMask.

1. Install the dependencies and create your `.env` file from `.env.example`, then fill in your Pinata keys:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Start the local blockchain and keep this terminal open:

   ```bash
   npm run node
   ```

3. In a second terminal, compile and deploy the smart contract. It keeps the existing contract if nothing has changed. If you change `ArtChain.sol`, a new contract is deployed and artworks must be registered again:

   ```bash
   npm run deploy
   ```

4. Start the web server:

   ```bash
   npm start
   ```

5. Open http://localhost:3000 and connect MetaMask to the local Hardhat network (RPC URL `http://127.0.0.1:8545`, chain ID `31337`).

The local blockchain is saved in `.hardhat-node/` and restored when you run `npm run node` again, so registered artworks and MetaMask nonces stay valid. Start it with `npm run node`, or with `npx hardhat node`.

To start over with an empty blockchain, stop the node and run `npm run node:reset`. Then deploy again and clear the activity and nonce data in MetaMask once. Artworks registered before the reset must be registered again.

## Tests

```bash
npm test
```
