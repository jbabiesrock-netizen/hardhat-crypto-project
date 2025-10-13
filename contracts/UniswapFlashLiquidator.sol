// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IUniswapV3Pool {
    function flash(
        address recipient,
        uint256 amount0,
        uint256 amount1,
        bytes calldata data
    ) external;
    
    function token0() external view returns (address);
    function token1() external view returns (address);
}

interface IPool {
    function liquidationCall(
        address collateralAsset,
        address debtAsset,
        address user,
        uint256 debtToCover,
        bool receiveAToken
    ) external;
}

interface ISwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint160 sqrtPriceLimitX96;
    }
    function exactInputSingle(ExactInputSingleParams calldata params) external returns (uint256 amountOut);
}

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

contract UniswapFlashLiquidator {
    address public owner;
    address public immutable aavePool;
    address public immutable uniswapRouter;
    
    event LiquidationExecuted(
        address indexed borrower,
        address collateralAsset,
        address debtAsset,
        uint256 debtToCover,
        uint256 profit
    );
    
    struct FlashCallbackData {
        address borrower;
        address collateralAsset;
        address debtAsset;
        uint256 debtToCover;
        uint24 swapFee;
        address pool;
    }
    
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }
    
    constructor(address _aavePool, address _uniswapRouter) {
        owner = msg.sender;
        aavePool = _aavePool;
        uniswapRouter = _uniswapRouter;
    }
    
    function executeFlashLiquidation(
        address borrower,
        address collateralAsset,
        address debtAsset,
        uint256 debtToCover,
        address uniswapPool,
        uint24 swapFee
    ) external onlyOwner {
        FlashCallbackData memory data = FlashCallbackData({
            borrower: borrower,
            collateralAsset: collateralAsset,
            debtAsset: debtAsset,
            debtToCover: debtToCover,
            swapFee: swapFee,
            pool: uniswapPool
        });
        
        address token0 = IUniswapV3Pool(uniswapPool).token0();
        address token1 = IUniswapV3Pool(uniswapPool).token1();
        
        uint256 amount0 = debtAsset == token0 ? debtToCover : 0;
        uint256 amount1 = debtAsset == token1 ? debtToCover : 0;
        
        IUniswapV3Pool(uniswapPool).flash(
            address(this),
            amount0,
            amount1,
            abi.encode(data)
        );
    }
    
    function uniswapV3FlashCallback(
        uint256 fee0,
        uint256 fee1,
        bytes calldata data
    ) external {
        FlashCallbackData memory decoded = abi.decode(data, (FlashCallbackData));
        
        require(msg.sender == decoded.pool, "Invalid callback");
        
        IERC20(decoded.debtAsset).approve(aavePool, decoded.debtToCover);
        
        IPool(aavePool).liquidationCall(
            decoded.collateralAsset,
            decoded.debtAsset,
            decoded.borrower,
            decoded.debtToCover,
            false
        );
        
        uint256 collateralReceived = IERC20(decoded.collateralAsset).balanceOf(address(this));
        
        uint256 debtTokenReceived;
        if (decoded.collateralAsset != decoded.debtAsset) {
            IERC20(decoded.collateralAsset).approve(uniswapRouter, collateralReceived);
            
            debtTokenReceived = ISwapRouter(uniswapRouter).exactInputSingle(
                ISwapRouter.ExactInputSingleParams({
                    tokenIn: decoded.collateralAsset,
                    tokenOut: decoded.debtAsset,
                    fee: decoded.swapFee,
                    recipient: address(this),
                    deadline: block.timestamp,
                    amountIn: collateralReceived,
                    sqrtPriceLimitX96: 0
                })
            );
        } else {
            debtTokenReceived = collateralReceived;
        }
        
        uint256 flashFee = fee0 > 0 ? fee0 : fee1;
        uint256 amountOwed = decoded.debtToCover + flashFee;
        
        require(debtTokenReceived >= amountOwed, "Insufficient to repay flash");
        
        IERC20(decoded.debtAsset).transfer(decoded.pool, amountOwed);
        
        uint256 profit = debtTokenReceived - amountOwed;
        
        emit LiquidationExecuted(
            decoded.borrower,
            decoded.collateralAsset,
            decoded.debtAsset,
            decoded.debtToCover,
            profit
        );
    }
    
    function withdrawToken(address token, uint256 amount) external onlyOwner {
        IERC20(token).transfer(owner, amount);
    }
    
    function withdrawNative() external onlyOwner {
        payable(owner).transfer(address(this).balance);
    }
    
    receive() external payable {}
}
