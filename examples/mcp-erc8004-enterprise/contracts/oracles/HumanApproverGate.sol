// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "../registries/IParticipantRegistry.sol";

/**
 * @title HumanApproverGate
 * @notice Shared Tier 2 human-approval check for the AML, Credit Risk and Legal oracles.
 *
 * A human decision (clear / approve / reject / bilateral sign-off) is accepted only
 * from an address registered as an approver in the ParticipantRegistry:
 *
 *   - Normal review (InHumanReview): a standard approver OR a senior approver.
 *   - Escalated review:              a senior approver only.
 *   - If the agent was minted with a participantId, the approver must belong to that
 *     same participant (institution). Agents minted without one (participantId == 0)
 *     accept any active registered approver.
 *
 * Fail-closed: until the owner calls setParticipantRegistry(), every human decision
 * reverts. The registry can be replaced by the owner but never cleared.
 *
 * Agent-wallet exclusions (an agent may not approve its own or its counterparty's
 * request) stay in each oracle, because they depend on the request's agent ids.
 */
abstract contract HumanApproverGate is Ownable {

    IParticipantRegistry public participantRegistry;

    event ParticipantRegistrySet(address indexed participantRegistry);

    /// @notice Emitted for every accepted human decision, so the audit trail
    ///         records *who* decided, not only *what* was decided.
    event HumanDecision(
        bytes32 indexed requestId,
        bytes32 indexed flowId,
        address indexed approver,
        bytes32 action,
        uint256 timestamp
    );

    constructor() Ownable(msg.sender) {}

    /**
     * @notice Configure the ParticipantRegistry used to authorise human approvers.
     *         Owner only. Cannot be set to the zero address (the gate cannot be disabled).
     */
    function setParticipantRegistry(address participantRegistry_) external onlyOwner {
        require(participantRegistry_ != address(0), "HumanApproverGate: zero registry");
        participantRegistry = IParticipantRegistry(participantRegistry_);
        emit ParticipantRegistrySet(participantRegistry_);
    }

    /**
     * @dev True if msg.sender may decide for an agent owned by `participantId`.
     * @param participantId Owning institution of the agent (bytes32(0) if not recorded).
     * @param escalated     True when the request is in the escalated (senior) path.
     */
    function _isHumanApprover(bytes32 participantId, bool escalated) internal view returns (bool) {
        IParticipantRegistry reg = participantRegistry;
        require(address(reg) != address(0), "HumanApproverGate: participant registry not set");

        if (participantId == bytes32(0)) {
            if (reg.isSeniorApprover(msg.sender)) return true;
            return !escalated && reg.isApprover(msg.sender);
        }

        if (!reg.isActive(participantId)) return false;
        if (reg.isSeniorApproverFor(participantId, msg.sender)) return true;
        return !escalated && reg.isApproverFor(participantId, msg.sender);
    }

    /// @dev Reverts unless msg.sender may decide for an agent owned by `participantId`.
    function _requireHumanApprover(bytes32 participantId, bool escalated) internal view {
        require(
            _isHumanApprover(participantId, escalated),
            escalated
                ? "HumanApproverGate: caller is not a senior approver"
                : "HumanApproverGate: caller is not an authorised approver"
        );
    }

    function _emitHumanDecision(bytes32 requestId, bytes32 flowId, bytes32 action) internal {
        emit HumanDecision(requestId, flowId, msg.sender, action, block.timestamp);
    }
}
