const hre = require('hardhat');
const { AMOY_CHAIN_ID, validateBlockchainEnv } = require('./check-blockchain-env');

async function main() {
  const report = validateBlockchainEnv(process.env, { requireContractAddress: true });
  if (!report.ready) {
    throw new Error(`Cannot authorize operator:\n- ${report.errors.join('\n- ')}`);
  }

  const network = await hre.ethers.provider.getNetwork();
  if (Number(network.chainId) !== AMOY_CHAIN_ID) {
    throw new Error(
      `Refusing operator authorization: connected network chain ID is ${network.chainId}, expected Polygon Amoy (${AMOY_CHAIN_ID}).`
    );
  }

  const address = report.variables.BLOCKCHAIN_OPERATOR_ADDRESS.address;
  const contractAddress = report.variables.AGRISETTLEX_CONTRACT_ADDRESS.address;

  const code = await hre.ethers.provider.getCode(contractAddress);
  if (!code || code === '0x') {
    throw new Error(`No contract bytecode found at ${contractAddress} on Polygon Amoy.`);
  }

  const [signer] = await hre.ethers.getSigners();
  const registry = await hre.ethers.getContractAt('AgriSettleXRegistry', contractAddress, signer);
  const owner = await registry.owner();
  if (owner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Signer ${signer.address} is not the contract owner (${owner}). Only the owner can authorize operators.`);
  }

  const alreadyAuthorized = await registry.operators(address);
  if (alreadyAuthorized) {
    console.log('Backend operator is already authorized:', address);
    return;
  }

  const tx = await registry.setOperator(address, true);
  await tx.wait();
  const verified = await registry.operators(address);
  console.log('Authorized backend operator:', address, 'status:', verified);
  console.log('Transaction:', tx.hash);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
