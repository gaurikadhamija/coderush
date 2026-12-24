// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Stores only document fingerprints and workflow attestations.
/// Personal data, invoice files, bank details and commercial documents stay off-chain.
contract AgriSettleXRegistry {
    address public owner;
    mapping(address => bool) public operators;
    mapping(bytes32 => bool) private documentExists;
    mapping(bytes32 => bool) private workflowEventExists;
    uint256 public recordCount;

    event OperatorUpdated(address indexed operator, bool enabled);
    event WorkflowEventRecorded(bytes32 indexed eventHash, string entityType, string entityId, string eventType, address indexed actor);
    event DocumentAnchored(
        uint256 indexed recordId,
        bytes32 indexed documentHash,
        string entityType,
        string entityId,
        address indexed actor
    );

    modifier onlyOperator() {
        require(msg.sender == owner || operators[msg.sender], "Not an authorised operator");
        _;
    }

    constructor() {
        owner = msg.sender;
        operators[msg.sender] = true;
    }

    function setOperator(address account, bool enabled) external {
        require(msg.sender == owner, "Only owner");
        operators[account] = enabled;
        emit OperatorUpdated(account, enabled);
    }

    function anchorDocument(bytes32 documentHash, string calldata entityType, string calldata entityId)
        external onlyOperator returns (uint256)
    {
        require(documentHash != bytes32(0), "Empty document hash");
        require(!documentExists[documentHash], "Hash already anchored");
        require(bytes(entityType).length > 0 && bytes(entityId).length > 0, "Missing entity reference");
        documentExists[documentHash] = true;
        recordCount += 1;
        emit DocumentAnchored(recordCount, documentHash, entityType, entityId, msg.sender);
        return recordCount;
    }

    function recordWorkflowEvent(bytes32 eventHash, string calldata entityType, string calldata entityId, string calldata eventType)
        external onlyOperator
    {
        require(eventHash != bytes32(0), "Empty event hash");
        require(!workflowEventExists[eventHash], "Event already recorded");
        require(bytes(entityType).length > 0 && bytes(entityId).length > 0 && bytes(eventType).length > 0, "Missing event details");
        workflowEventExists[eventHash] = true;
        emit WorkflowEventRecorded(eventHash, entityType, entityId, eventType, msg.sender);
    }

    function verifyDocument(bytes32 documentHash) external view returns (bool) {
        return documentExists[documentHash];
    }

    function verifyWorkflowEvent(bytes32 eventHash) external view returns (bool) {
        return workflowEventExists[eventHash];
    }
}
