// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface IAavePool {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;
}

interface IUniswapV2Router {
    function swapExactTokensForTokens(
        uint amountIn,
        uint amountOutMin,
        address[] calldata path,
        address to,
        uint deadline
    ) external returns (uint[] memory amounts);
    
    function getAmountsOut(uint amountIn, address[] calldata path) external view returns (uint[] memory amounts);
}

interface IUniswapV3Router {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }
    
    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
}

contract FlashArbitrage is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    
    address public constant AAVE_POOL = 0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2;
    address public constant UNISWAP_V2_ROUTER = 0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D;
    address public constant UNISWAP_V3_ROUTER = 0xE592427A0AEce92De3Edee1F18E0157C05861564;
    
    uint256 public constant MIN_PROFIT = 100; // Minimum profit in basis points (1%)
    uint256 public constant MAX_SLIPPAGE = 50; // Maximum slippage in basis points (0.5%)
    
    mapping(address => bool) public authorizedExecutors;
    
    struct ArbitrageOpportunity {
        address tokenA;
        address tokenB;
        uint256 amountIn;
        uint256 expectedProfit;
        address[] path1;
        address[] path2;
        uint24 fee1;
        uint24 fee2;
    }
    
    struct FlashCallbackData {
        address tokenA;
        address tokenB;
        uint256 amountIn;
        address[] path1;
        address[] path2;
        uint24 fee1;
        uint24 fee2;
    }
    
    event ArbitrageExecuted(
        address indexed tokenA,
        address indexed tokenB,
        uint256 amountIn,
        uint256 profit,
        uint256 timestamp
    );
    
    event OpportunityFound(
        address indexed tokenA,
        address indexed tokenB,
        uint256 potentialProfit,
        uint256 timestamp
    );
    
    modifier onlyAuthorized() {
        require(authorizedExecutors[msg.sender] || msg.sender == owner(), "Not authorized");
        _;
    }
    
    constructor() {
        authorizedExecutors[msg.sender] = true;
    }
    
    function setExecutor(address executor, bool authorized) external onlyOwner {
        authorizedExecutors[executor] = authorized;
    }
    
    function executeArbitrage(
        address tokenA,
        address tokenB,
        uint256 amountIn,
        address[] calldata path1,
        address[] calldata path2,
        uint24 fee1,
        uint24 fee2
    ) external onlyAuthorized nonReentrant {
        require(amountIn > 0, "Invalid amount");
        require(path1.length >= 2 && path2.length >= 2, "Invalid paths");
        
        // Execute flash loan
        bytes memory params = abi.encode(
            FlashCallbackData({
                tokenA: tokenA,
                tokenB: tokenB,
                amountIn: amountIn,
                path1: path1,
                path2: path2,
                fee1: fee1,
                fee2: fee2
            })
        );
        
        IAavePool(AAVE_POOL).flashLoanSimple(
            address(this),
            tokenA,
            amountIn,
            params,
            0
        );
    }
    
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        require(msg.sender == AAVE_POOL, "Only Aave pool");
        require(initiator == address(this), "Invalid initiator");
        
        FlashCallbackData memory data = abi.decode(params, (FlashCallbackData));
        
        uint256 amountToRepay = amount + premium;
        
        // Execute arbitrage trades
        uint256 finalAmount = _executeArbitrageTrades(data, amount);
        
        require(finalAmount > amountToRepay, "Insufficient profit");
        
        // Repay flash loan
        IERC20(asset).safeApprove(AAVE_POOL, amountToRepay);
        
        uint256 profit = finalAmount - amountToRepay;
        
        emit ArbitrageExecuted(
            data.tokenA,
            data.tokenB,
            amount,
            profit,
            block.timestamp
        );
        
        return true;
    }
    
    function _executeArbitrageTrades(
        FlashCallbackData memory data,
        uint256 amount
    ) internal returns (uint256) {
        // Trade 1: tokenA -> tokenB
        IERC20(data.tokenA).safeApprove(UNISWAP_V2_ROUTER, amount);
        
        uint256 amountB = IUniswapV2Router(UNISWAP_V2_ROUTER).swapExactTokensForTokens(
            amount,
            0,
            data.path1,
            address(this),
            block.timestamp + 300
        )[data.path1.length - 1];
        
        // Trade 2: tokenB -> tokenA
        IERC20(data.tokenB).safeApprove(UNISWAP_V2_ROUTER, amountB);
        
        uint256 finalAmount = IUniswapV2Router(UNISWAP_V2_ROUTER).swapExactTokensForTokens(
            amountB,
            amount, // Ensure we get at least our original amount back
            data.path2,
            address(this),
            block.timestamp + 300
        )[data.path2.length - 1];
        
        return finalAmount;
    }
    
    function checkArbitrage(
        address tokenA,
        address tokenB,
        uint256 amountIn,
        address[] calldata path1,
        address[] calldata path2
    ) external view returns (uint256 profit, bool profitable) {
        try IUniswapV2Router(UNISWAP_V2_ROUTER).getAmountsOut(amountIn, path1) returns (
            uint256[] memory amounts1
        ) {
            uint256 amountB = amounts1[amounts1.length - 1];
            
            try IUniswapV2Router(UNISWAP_V2_ROUTER).getAmountsOut(amountB, path2) returns (
                uint256[] memory amounts2
            ) {
                uint256 finalAmount = amounts2[amounts2.length - 1];
                
                // Calculate profit with fees and slippage
                uint256 minProfit = (amountIn * MIN_PROFIT) / 10000;
                profit = finalAmount > amountIn ? finalAmount - amountIn : 0;
                profitable = profit >= minProfit;
            } catch {
                profit = 0;
                profitable = false;
            }
        } catch {
            profit = 0;
            profitable = false;
        }
    }
    
    function withdrawTokens(address token, uint256 amount) external onlyOwner {
        IERC20(token).safeTransfer(owner(), amount);
    }
    
    function withdrawETH() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }
    
    receive() external payable {}
}
