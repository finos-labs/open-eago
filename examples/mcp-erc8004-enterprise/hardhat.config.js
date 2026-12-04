require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("@openzeppelin/hardhat-upgrades");

module.exports = {
  solidity: {
    // 0.8.30 is the newest compiler Hardhat 2 supports for stack traces;
    // OpenZeppelin 5.6 needs >= 0.8.24 and a Cancun+ EVM target (mcopy).
    version: "0.8.30",
    settings: {
      optimizer: { enabled: true, runs: 1 },
      viaIR: true,
      evmVersion: "prague"
    }
  },
  networks: {
    hardhat: {},
    localhost: {
      url: "http://127.0.0.1:8545"
    }
  }
};