// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Pure interfaces - no imports needed!
interface IUniswapV3Pool {
    function flash(
        address recipient,
        uint256 amount0,
        uint256 amount1,
        bytes calldata data
    ) external;
    
    function token0() external view returns (address);
    function token1() external view returns (address);
    function fee() external view returns (uint24);
}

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
}

/**
 * @title UniswapFlashArbitrage
 * @notice Executes arbitrage using Uniswap V3 flash swaps
 * @dev No Aave dependency - uses Uniswap V3 pools for flash liquidity
 */
contract UniswapFlashArbitrage {
    address public owner;
    address public immutable uniswapRouter;
    
    event ArbitrageExecuted(
        address indexed token0,
        address indexed token1,
        uint256 amountBorrowed,
        uint256 profit,
        uint256 fee
    );
    
    event ArbitrageFailed(
        address indexed token0,
        address indexed token1,
        string reason
    );
    
    constructor(address _uniswapRouter) {
        owner = msg.sender;
        uniswapRouter = _uniswapRouter;
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    /**
     * @notice Execute arbitrage using flash swap
     * @param flashPool Pool to borrow from
     * @param buyDex DEX to buy from (router address)
     * @param sellDex DEX to sell to (router address)
     * @param tokenIn Token to start with
     * @param tokenOut Token to arbitrage
     * @param amount Amount to borrow
     * @param buyFee Fee tier for buy DEX
     * @param sellFee Fee tier for sell DEX
     */
    function executeArbitrage(
        address flashPool,
        address buyDex,
        address sellDex,
        address tokenIn,
        address tokenOut,
        uint256 amount,
        uint24 buyFee,
        uint24 sellFee
    ) external onlyOwner {
        require(amount > 0, "Amount must be > 0");
        
        // Encode arbitrage parameters
        bytes memory data = abi.encode(
            buyDex,
            sellDex,
            tokenIn,
            tokenOut,
            buyFee,
            sellFee,
            msg.sender
        );
        
        // Determine which token to borrow
        address token0 = IUniswapV3Pool(flashPool).token0();
        address token1 = IUniswapV3Pool(flashPool).token1();
        
        uint256 amount0 = tokenIn == token0 ? amount : 0;
        uint256 amount1 = tokenIn == token1 ? amount : 0;
        
        require(amount0 > 0 || amount1 > 0, "Invalid token");
        
        // Execute flash swap
        IUniswapV3Pool(flashPool).flash(address(this), amount0, amount1, data);
    }
    
    /**
     * @notice Uniswap V3 flash callback
     * @dev Called by Uniswap pool after flash loan
     */
    function uniswapV3FlashCallback(
        uint256 fee0,
        uint256 fee1,
        bytes calldata data
    ) external {
        // Decode parameters
        (
            address buyDex,
            address sellDex,
            address tokenIn,
            address tokenOut,
            uint24 buyFee,
            uint24 sellFee,
            address initiator
        ) = abi.decode(data, (address, address, address, address, uint24, uint24, address));
        
        // Get borrowed amount
        uint256 amountBorrowed = IERC20(tokenIn).balanceOf(address(this));
        uint256 flashFee = fee0 > 0 ? fee0 : fee1;
        uint256 amountToRepay = amountBorrowed + flashFee;
        
        try this._executeArbitrageTrade(
            buyDex,
            sellDex,
            tokenIn,
            tokenOut,
            amountBorrowed,
            buyFee,
            sellFee
        ) returns (uint256 finalAmount) {
            
            // Check if profitable
            require(finalAmount >= amountToRepay, "Unprofitable");
            
            // Repay flash loan
            require(
                IERC20(tokenIn).transfer(msg.sender, amountToRepay),
                "Repayment failed"
            );
            
            // Send profit to initiator
            uint256 profit = finalAmount - amountToRepay;
            if (profit > 0) {
                IERC20(tokenIn).transfer(initiator, profit);
            }
            
            emit ArbitrageExecuted(tokenIn, tokenOut, amountBorrowed, profit, flashFee);
            
        } catch Error(string memory reason) {
            // Revert to return borrowed funds
            emit ArbitrageFailed(tokenIn, tokenOut, reason);
            revert(reason);
        }
    }
    
    /**
     * @notice Execute the actual arbitrage trade
     * @dev External function to enable try/catch
     */
    function _executeArbitrageTrade(
        address buyDex,
        address sellDex,
        address tokenIn,
        address tokenOut,
        uint256 amount,
        uint24 buyFee,
        uint24 sellFee
    ) external returns (uint256) {
        require(msg.sender == address(this), "Internal only");
        
        // Step 1: Buy tokenOut on buyDex
        IERC20(tokenIn).approve(buyDex, amount);
        
        ISwapRouter.ExactInputSingleParams memory buyParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: tokenIn,
            tokenOut: tokenOut,
            fee: buyFee,
            recipient: address(this),
            deadline: block.timestamp,
            amountIn: amount,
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
        
        return finalAmount;
    }
    
    /**
     * @notice Withdraw stuck tokens (emergency)
     */
    function withdrawToken(address token, uint256 amount) external onlyOwner {
        IERC20(token).transfer(owner, amount);
    }
    
    /**
     * @notice Transfer ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }
}
