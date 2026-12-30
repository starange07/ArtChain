import hre from "hardhat";
import fs from 'fs';
import path from "path";
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const deployDir = path.join(__dirname, "../deployments/localhost");
const deployFile = path.join(deployDir, "ArtChain.json");

// Blockchain local được giữ qua các lần khởi động lại, nên không deploy lại một contract không đổi:
// địa chỉ mới sẽ làm mất liên kết với các tác phẩm đã đăng ký.
async function findCurrentDeployment(ethers) {
  if (!fs.existsSync(deployFile)) return null;
  const { address } = JSON.parse(fs.readFileSync(deployFile, "utf-8"));
  const { deployedBytecode } = await hre.artifacts.readArtifact("ArtChain");
  return (await ethers.provider.getCode(address)) === deployedBytecode ? address : null;
}

async function main() {
  const { ethers } = await hre.network.connect(); 

  const currentAddress = await findCurrentDeployment(ethers);
  if (currentAddress) {
    console.log("Contract ArtChain đã có sẵn tại địa chỉ:", currentAddress);
    return;
  }

  console.log("Đang tiến hành deploy contract ArtChain...");

  const ArtChain = await ethers.getContractFactory("ArtChain");
  const artChain = await ArtChain.deploy();

  await artChain.waitForDeployment();

  const contractAddress = await artChain.getAddress();
  console.log("Contract ArtChain đã được deploy tại địa chỉ:", contractAddress);

  if (!fs.existsSync(deployDir)) {
      fs.mkdirSync(deployDir, { recursive: true });
  }

  const deployData = {
        address: contractAddress,
        network: "localhost",
        deployedAt: new Date().toISOString()
    };

    fs.writeFileSync(
        deployFile,
        JSON.stringify(deployData, null, 2)
    );
    console.log(`Saved deployment info to: ${deployFile}`);

}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});