const hre = require('hardhat');
const { AMOY_CHAIN_ID, validateBlockchainEnv } = require('./check-blockchain-env');

async function main() {
  const report = validateBlockchainEnv(process.env, { requireContractAddress: false });
  if (!report.variables.DEPLOYER_PRIVATE_KEY.valid) {
    throw new Error('Set a valid DEPLOYER_PRIVATE_KEY in server/.env or server secrets before deploying.');
  }
  if (!report.variables.POLYGON_AMOY_CHAIN_ID.isAmoy) {
    throw new Error(`Deployment aborted: POLYGON_AMOY_CHAIN_ID must be ${AMOY_CHAIN_ID} (Polygon Amoy).`);
  }

  const network = await hre.ethers.provider.getNetwork();
  if (Number(network.chainId) !== AMOY_CHAIN_ID) {
    throw new Error(
      `Refusing deployment: connected network chain ID is ${network.chainId}, expected Polygon Amoy (${AMOY_CHAIN_ID}).`
    );
  }

  if (
    report.variables.BLOCKCHAIN_OPERATOR_ADDRESS.configured &&
    !report.variables.BLOCKCHAIN_OPERATOR_ADDRESS.valid
  ) {
    throw new Error('BLOCKCHAIN_OPERATOR_ADDRESS is set but invalid.');
  }
  if (
    report.variables.BLOCKCHAIN_PRIVATE_KEY.valid &&
    report.variables.BLOCKCHAIN_OPERATOR_ADDRESS.valid &&
    !report.variables.BLOCKCHAIN_OPERATOR_ADDRESS.matchesOperatorKey
  ) {
    throw new Error('BLOCKCHAIN_OPERATOR_ADDRESS does not match the address derived from BLOCKCHAIN_PRIVATE_KEY.');
  }

  const [deployer] = await hre.ethers.getSigners();
  if (!deployer) {
    throw new Error('No deployer signer available for network ' + hre.network.name);
  }

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  if (balance === 0n) {
    throw new Error(`Deployer wallet ${deployer.address} has 0 POL on Polygon Amoy. Fund it with testnet POL before deploying.`);
  }

  console.log('Deploying AgriSettleXRegistry with deployer:', deployer.address);
  console.log('Deployer balance:', hre.ethers.formatEther(balance), 'POL');
  console.log('Network:', hre.network.name, 'Chain ID:', Number(network.chainId));

  const Factory = await hre.ethers.getContractFactory('AgriSettleXRegistry');
  const contract = await Factory.deploy();
  await contract.waitForDeployment();
  const deployedAddress = await contract.getAddress();

  console.log('AgriSettleXRegistry deployed at:', deployedAddress);
  console.log('Set AGRISETTLEX_CONTRACT_ADDRESS to this address in server secrets / server/.env.');
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
