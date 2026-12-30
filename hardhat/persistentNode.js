import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Transaction } from "ethers";

// `hardhat node` luôn bắt đầu một blockchain trống, trong khi MetaMask vẫn nhớ nonce và số block cũ.
// Plugin này lưu từng block ra file và chạy lại chúng khi node khởi động, nên nonce, địa chỉ
// contract và mã giao dịch giữ nguyên qua các lần khởi động lại.

const NETWORK_NAME = "node";

// Mốc bắt đầu cố định, để các block đã lưu luôn nằm sau block đầu tiên
export const GENESIS_DATE = "2026-01-01T00:00:00Z";

const BLOCK_CREATING_METHODS = new Set([
  "eth_sendTransaction",
  "eth_sendRawTransaction",
  "evm_mine",
  "hardhat_mine",
]);

export function getBlocksFile(root) {
  return path.join(root, ".hardhat-node", "blocks.jsonl");
}

function readBlocks(file) {
  if (!existsSync(file)) return [];
  const lines = readFileSync(file, "utf-8").split("\n");
  const incomplete = lines.pop(); // Khác rỗng khi node bị tắt giữa lúc đang ghi
  if (incomplete) writeFileSync(file, lines.map((line) => `${line}\n`).join(""));
  return lines.map((line) => JSON.parse(line));
}

function appendBlock(file, block) {
  mkdirSync(path.dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(block)}\n`);
}

async function getBlock(provider, tag, withTransactions = false) {
  return provider.request({ method: "eth_getBlockByNumber", params: [tag, withTransactions] });
}

function toRawTransaction({ from, hash, r, s, v, yParity, ...tx }) {
  return Transaction.from({
    ...tx,
    type: Number(tx.type),
    nonce: Number(tx.nonce),
    gasLimit: tx.gas,
    data: tx.input,
    signature: { r, s, v: yParity ?? v },
  }).serialized;
}

async function replayBlocks(provider, blocks) {
  await provider.request({ method: "evm_setAutomine", params: [false] });
  for (const { timestamp, transactions } of blocks) {
    for (const raw of transactions) {
      await provider.request({ method: "eth_sendRawTransaction", params: [raw] });
    }
    await provider.request({ method: "evm_mine", params: [timestamp] });
  }
  await provider.request({ method: "evm_setAutomine", params: [true] });
}

/** Đưa đồng hồ của blockchain về giờ hiện tại, vì nó bắt đầu từ GENESIS_DATE. */
async function syncClock(provider) {
  const pending = await getBlock(provider, "pending");
  const behind = Math.floor(Date.now() / 1000) - Number(pending.timestamp);
  if (behind > 0) await provider.request({ method: "evm_increaseTime", params: [behind] });
}

async function restore(provider, file) {
  const blocks = readBlocks(file);
  try {
    await replayBlocks(provider, blocks);
    const latest = await getBlock(provider, "latest");
    if (Number(latest.number) !== blocks.length) throw new Error("Số block không khớp");
  } catch (error) {
    throw new Error(
      `Không khôi phục được blockchain từ ${file}: ${error.message}. Chạy "npm run node:reset" để bắt đầu lại từ đầu.`,
      { cause: error },
    );
  }
  await syncClock(provider);
  if (blocks.length > 0) console.log(`Đã khôi phục ${blocks.length} block từ lần chạy trước.`);
  return blocks.length;
}

async function createNetworkHooks() {
  let provider; // Chỉ có giá trị sau khi khôi phục xong
  let file;
  let savedBlocks = 0;
  let saving = Promise.resolve();

  async function saveNewBlocks() {
    const latest = Number((await getBlock(provider, "latest")).number);
    while (savedBlocks < latest) {
      const block = await getBlock(provider, `0x${(savedBlocks + 1).toString(16)}`, true);
      appendBlock(file, {
        timestamp: block.timestamp,
        transactions: block.transactions.map(toRawTransaction),
      });
      savedBlocks += 1;
    }
  }

  return {
    async newConnection(context, next) {
      const connection = await next(context);
      if (connection.networkName === NETWORK_NAME) {
        file = getBlocksFile(context.config.paths.root);
        savedBlocks = await restore(connection.provider, file);
        provider = connection.provider;
      }
      return connection;
    },

    async onRequest(context, connection, request, next) {
      try {
        return await next(context, connection, request);
      } finally {
        // Giao dịch bị revert vẫn vào block và vẫn dùng một nonce, nên cũng phải lưu
        if (provider !== undefined && connection.provider === provider
          && BLOCK_CREATING_METHODS.has(request.method)) {
          saving = saving.catch(() => {}).then(saveNewBlocks);
          await saving;
        }
      }
    },
  };
}

export default {
  id: "artchain-persistent-node",
  hookHandlers: {
    network: async () => ({ default: createNetworkHooks }),
  },
};
