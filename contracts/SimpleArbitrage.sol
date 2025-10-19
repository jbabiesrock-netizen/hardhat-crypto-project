// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ISwapRouter {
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

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/**
 * @title SimpleArbitrage
 * @notice Executes simple arbitrage trades between two DEXs using your own capital
 * @dev No flash loans - requires funding the contract first
 */
contract SimpleArbitrage {
    address public owner;
    
    event ArbitrageExecuted(
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 amountIn,
        uint256 profit
    );
    
    event ArbitrageFailed(
        address indexed tokenIn,
        address indexed tokenOut,
        string reason
    );
    
    constructor() {
        owner = msg.sender;
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    /**
     * @notice Execute arbitrage between two DEXs
     * @param buyDex DEX to buy from (router address)
     * @param sellDex DEX to sell to (router address)
     * @param tokenIn Token to start with
     * @param tokenOut Token to arbitrage
     * @param amountIn Amount to trade
     * @param buyFee Fee tier for buy DEX (e.g., 3000 for 0.3%)
     * @param sellFee Fee tier for sell DEX
     * @param minProfit Minimum profit required (in tokenIn)
     */
    function executeArbitrage(
        address buyDex,
        address sellDex,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint24 buyFee,
        uint24 sellFee,
        uint256 minProfit
    ) external onlyOwner returns (uint256 profit) {
        require(amountIn > 0, "Amount must be > 0");
        require(buyDex != address(0) && sellDex != address(0), "Invalid DEX");
        
        uint256 initialBalance = IERC20(tokenIn).balanceOf(address(this));
        require(initialBalance >= amountIn, "Insufficient balance");
        
        // Step 1: Buy tokenOut on buyDex
        IERC20(tokenIn).approve(buyDex, amountIn);
        
        ISwapRouter.ExactInputSingleParams memory buyParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            fee: buyFee,
            recipient: address(this),
            deadline: block.timestamp,
            amountIn: amountIn,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });
        
        uint256 amountOut = ISwapRouter(buyDex).exactInputSingle(buyParams);
        require(amountOut > 0, "Buy failed");
        
        // Step 2: Sell tokenOut on sellDex
        IERC20(tokenOut).approve(sellDex, amountOut);
        
        ISwapRouter.ExactInputSingleParams memory sellParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: tokenOut,
            tokenOut: tokenIn,
            fee: sellFee,
            recipient: address(this),
            deadline: block.timestamp,
            amountIn: amountOut,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });
        
        uint256 finalAmount = ISwapRouter(sellDex).exactInputSingle(sellParams);
        require(finalAmount > 0, "Sell failed");
        
        // Calculate profit
        uint256 finalBalance = IERC20(tokenIn).balanceOf(address(this));
        profit = finalBalance - initialBalance;
        
        require(profit >= minProfit, "Profit below minimum");
        
        emit ArbitrageExecuted(tokenIn, tokenOut, amountIn, profit);
        
        return profit;
    }
    
    /**
     * @notice Deposit tokens into the contract
     */
    function deposit(address token, uint256 amount) external onlyOwner {
        require(
            IERC20(token).transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );
    }
    
    /**
     * @notice Withdraw tokens from the contract
     */
    function withdraw(address token, uint256 amount) external onlyOwner {
        require(
            IERC20(token).transfer(owner, amount),
            "Transfer failed"
        );
    }
    
    /**
     * @notice Withdraw all tokens of a specific type
     */
    function withdrawAll(address token) external onlyOwner {
        uint256 balance = IERC20(token).balanceOf(address(this));
        require(balance > 0, "No balance");
        require(
            IERC20(token).transfer(owner, balance),
            "Transfer failed"
        );
    }
    
    /**
     * @notice Transfer ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }
    
    /**
     * @notice Get token balance
     */
    function getBalance(address token) external view returns (uint256) {
        return IERC20(token).balanceOf(address(this));
    }
}
