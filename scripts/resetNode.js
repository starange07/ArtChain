import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getBlocksFile } from "../hardhat/persistentNode.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

fs.rmSync(getBlocksFile(root), { force: true });
console.log("Đã xóa blockchain local. Chạy lại \"npm run node\" rồi \"npm run deploy\".");
console.log("Sau đó, vào MetaMask và xóa dữ liệu hoạt động (activity and nonce data) một lần.");
