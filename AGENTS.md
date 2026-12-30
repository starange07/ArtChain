# ArtChain: Hardhat + ethers + Express project

## Project layout

```
contracts/        Solidity source files (*.sol)
test/             TypeScript integration tests
hardhat/          Hardhat plugin that saves and restores the local blockchain
scripts/          Deployment and local node scripts
src/              Express server (config, controllers, middleware, models, routes, services)
src/public/       Browser JavaScript and assets
src/views/        HTML pages
server.js         Server entry point
hardhat.config.js
```

## Working in this project

When writing or modifying tests, configuring `hardhat.config.js`, or interacting with the network from TypeScript, invoke the **`hardhat`** skill. It covers Solidity and TypeScript testing, how to choose between them, `forge-std` cheatcodes, the `network.create()` API, `networkHelpers`, and the compile-then-typecheck workflow. The skill itself points to the matching `hardhat-toolbox-*` skill for toolbox-specific guidance (signers, contract interaction, assertions).

## Docs

- Hardhat 3 — https://hardhat.org/llms.txt
- ethers.js — https://docs.ethers.org/v6/
