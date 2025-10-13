// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// OpenZeppelin Contracts v5 Imports
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

// Aave V3 and Uniswap V3 Interfaces
import "@aave/core-v3/contracts/interfaces/IPool.sol";
import "@uniswap/v3-periphery/contracts/interfaces/ISwapRouter.sol";

/// @title Liquidation Bot for Aave V3 on Polygon
/// @author 
/// @notice This contract enables liquidations of unhealthy Aave positions and swaps collateral to debt assets via Uniswap V3
contract LiquidationBot is Pausable, ReentrancyGuard, Ownable {
    IPool public immutable aavePool;
    ISwapRouter public immutable uniswapRouter;

    /// @notice Polygon Mainnet USDC token address
    address public constant POLYGON_USDC_ADDRESS = 0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174;
    /// @notice Polygon Mainnet USDT token address
    address public constant POLYGON_USDT_ADDRESS = 0xc2132D05D31c914a87C6611C10748AEb04B58e8F;

    /// @notice Emitted when a liquidation opportunity is detected
    /// @param user The address of the user who may be liquidated
    /// @param collateralAsset The collateral token address
    /// @param debtAsset The debt token address
    /// @param healthFactor User's health factor at detection time
    /// @param potentialProfit Estimated profit from liquidation
    /// @param timestamp Block timestamp when opportunity was detected
    event OpportunityFound(
        address indexed user,
        address collateralAsset,
        address debtAsset,
        uint256 healthFactor,
        uint256 potentialProfit,
        uint256 timestamp
    );

    /// @notice Contract constructor initializing Aave Pool and Uniswap Router addresses
    /// @param _aavePool Address of the Aave Pool contract
    /// @param _uniswapRouter Address of the Uniswap V3 Router contract
    constructor(address _aavePool, address _uniswapRouter) Ownable(msg.sender) {
        aavePool = IPool(_aavePool);
        uniswapRouter = ISwapRouter(_uniswapRouter);
    }

    /// @notice Allows the owner to notify off-chain bots or oracles of liquidation opportunities
    /// @param user User account under consideration for liquidation
    /// @param collateralAsset Address of the collateral token
    /// @param debtAsset Address of the debt token
    /// @param estimatedHealthFactor The latest health factor estimate for the user
    /// @param estimatedProfit The estimated profit potential from liquidation
    function notifyOpportunity(
        address user,
        address collateralAsset,
        address debtAsset,
        uint256 estimatedHealthFactor,
        uint256 estimatedProfit
    ) external onlyOwner whenNotPaused {
        emit OpportunityFound(
            user,
            collateralAsset,
            debtAsset,
            estimatedHealthFactor,
            estimatedProfit,
            block.timestamp
        );
    }

    /// @notice Checks whether a user position is liquidatable based on health factor
    /// @param user The user account address to check
    /// @param collateralAsset The collateral token address (unused currently, reserved for future use)
    /// @param debtAsset The debt token address (unused currently, reserved for future use)
    /// @return isLiquidatable True if user health factor < 1 (liquidatable)
    /// @return healthFactor The user's current health factor returned by Aave Pool
    function checkLiquidationOpportunity(
        address user,
        address collateralAsset,
        address debtAsset
    ) external view whenNotPaused returns (bool isLiquidatable, uint256 healthFactor) {
        (, , , , , healthFactor) = aavePool.getUserAccountData(user);
        isLiquidatable = healthFactor < 1e18; // Health factor < 1 means liquidatable
        return (isLiquidatable, healthFactor);
    }

    /// @notice Executes liquidation on Aave, swaps collateral to debt asset, and transfers profit to owner
    /// @param user The user account address to liquidate
    /// @param collateralAsset Collateral token address to seize
    /// @param debtAsset Debt token address to cover
    /// @param debtToCover Amount of debt to cover in liquidation
    /// @return profit The net profit realized after covering debt and swapping collateral
    function executeLiquidation(
        address user,
        address collateralAsset,
        address debtAsset,
        uint256 debtToCover
    ) external onlyOwner nonReentrant whenNotPaused returns (uint256 profit) {
        // Step 1: Perform liquidation on Aave Pool
        aavePool.liquidationCall(collateralAsset, debtAsset, user, debtToCover, false);

        // Step 2: Get collateral token balance to swap back to debtAsset
        uint256 collateralBalance = IERC20(collateralAsset).balanceOf(address(this));
        if (collateralBalance == 0) return 0;

        // Approve Uniswap Router to spend collateral tokens
        IERC20(collateralAsset).approve(address(uniswapRouter), collateralBalance);

        // Prepare parameters to swap collateral for debt asset on Uniswap V3
        ISwapRouter.ExactInputSingleParams memory params = ISwapRouter.ExactInputSingleParams({
            tokenIn: collateralAsset,
            tokenOut: debtAsset,
            fee: 3000,
            recipient: address(this),
            deadline: block.timestamp + 300,
            amountIn: collateralBalance,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });

        // Perform swap on Uniswap Router
        uint256 swappedAmount = uniswapRouter.exactInputSingle(params);

        // Step 3: Calculate profit and transfer profit to owner
        uint256 debtBalance = IERC20(debtAsset).balanceOf(address(this));
        profit = debtBalance > debtToCover ? debtBalance - debtToCover : 0;
        if (profit > 0) {
            IERC20(debtAsset).transfer(owner(), profit);
        }
        return profit;
    }

    /// @notice Allows owner to withdraw tokens stuck in this contract
    /// @param token The address of the token to withdraw
    /// @param amount The amount of tokens to withdraw
    function withdrawToken(address token, uint256 amount) external onlyOwner {
        IERC20(token).transfer(owner(), amount);
    }

    /// @notice Allows the owner to pause the contract
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Allows the owner to unpause the contract
    function unpause() external onlyOwner {
        _unpause();
    }
}
