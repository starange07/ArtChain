import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

const CERT_ID = "CERT-1";
const HASH = ethers.sha256(ethers.toUtf8Bytes("artwork"));
const OTHER_HASH = ethers.sha256(ethers.toUtf8Bytes("other artwork"));
const CID = "QmArtwork";
const METADATA_HASH = ethers.sha256(ethers.toUtf8Bytes("metadata"));
const METADATA_CID = "QmMetadata";

describe("ArtChain", function () {
  it("registers an artwork and returns it by hash and by cert ID", async function () {
    const [owner] = await ethers.getSigners();
    const artChain = await ethers.deployContract("ArtChain");

    expect(await artChain.isArtworkRegistered(HASH)).to.equal(false);
    await artChain.registerArtwork(CERT_ID, HASH, CID, METADATA_HASH, METADATA_CID);
    expect(await artChain.isArtworkRegistered(HASH)).to.equal(true);

    for (const record of [
      await artChain.verifyArtwork(HASH),
      await artChain.getArtworkByCertId(CERT_ID),
    ]) {
      expect(record.certId).to.equal(CERT_ID);
      expect(record.hashSHA256).to.equal(HASH);
      expect(record.ipfsCid).to.equal(CID);
      expect(record.metadataHash).to.equal(METADATA_HASH);
      expect(record.metadataCid).to.equal(METADATA_CID);
      expect(record.owner).to.equal(owner.address);
    }
  });

  it("emits ArtworkRegistered with the caller as owner", async function () {
    const [, artist] = await ethers.getSigners();
    const artChain = await ethers.deployContract("ArtChain");

    const tx = await artChain.connect(artist).registerArtwork(CERT_ID, HASH, CID, METADATA_HASH, METADATA_CID);
    const block = await ethers.provider.getBlock(tx.blockNumber!);

    await expect(tx)
      .to.emit(artChain, "ArtworkRegistered")
      .withArgs(CERT_ID, HASH, CID, METADATA_HASH, METADATA_CID, artist.address, block!.timestamp);
  });

  it("rejects a hash or cert ID that is already registered", async function () {
    const artChain = await ethers.deployContract("ArtChain");
    await artChain.registerArtwork(CERT_ID, HASH, CID, METADATA_HASH, METADATA_CID);

    await expect(artChain.registerArtwork("CERT-2", HASH, CID, METADATA_HASH, METADATA_CID))
      .to.be.revertedWith("Artwork already exists");
    await expect(artChain.registerArtwork(CERT_ID, OTHER_HASH, CID, METADATA_HASH, METADATA_CID))
      .to.be.revertedWith("Cert ID already exists");
  });

  it("rejects empty input", async function () {
    const artChain = await ethers.deployContract("ArtChain");

    await expect(artChain.registerArtwork("", HASH, CID, METADATA_HASH, METADATA_CID))
      .to.be.revertedWith("Cert ID empty");
    await expect(artChain.registerArtwork(CERT_ID, ethers.ZeroHash, CID, METADATA_HASH, METADATA_CID))
      .to.be.revertedWith("SHA-256 empty");
    await expect(artChain.registerArtwork(CERT_ID, HASH, "", METADATA_HASH, METADATA_CID))
      .to.be.revertedWith("IPFS CID empty");
    await expect(artChain.registerArtwork(CERT_ID, HASH, CID, ethers.ZeroHash, METADATA_CID))
      .to.be.revertedWith("Metadata hash empty");
    await expect(artChain.registerArtwork(CERT_ID, HASH, CID, METADATA_HASH, ""))
      .to.be.revertedWith("Metadata CID empty");
  });

  it("reverts when looking up an unknown artwork", async function () {
    const artChain = await ethers.deployContract("ArtChain");

    await expect(artChain.verifyArtwork(HASH)).to.be.revertedWith("Artwork not found");
    await expect(artChain.getArtworkByCertId(CERT_ID)).to.be.revertedWith("Cert ID invalid");
  });
});
