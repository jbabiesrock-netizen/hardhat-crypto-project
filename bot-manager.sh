#!/bin/bash

# Bot Manager - Simple CLI for managing all bots
# Usage: ./bot-manager.sh [command]

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Bot configurations
declare -A BOTS=(
    ["jit"]="run-jit.js"
    ["arbitrage"]="run-arbitrage.js"
    ["arbitrage-optimized"]="run-arbitrage-optimized.js"
    ["yield"]="run-yield.js"
    ["flash-liquidation"]="run-flash-liquidation.js"
    ["dashboard"]="dashboard-server.js"
)

# Functions
print_header() {
    echo -e "${PURPLE}╔════════════════════════════════════════╗${NC}"
    echo -e "${PURPLE}║${NC}     ${CYAN}🤖 BOT MANAGER${NC}                  ${PURPLE}║${NC}"
    echo -e "${PURPLE}╚════════════════════════════════════════╝${NC}"
    echo ""
}

show_status() {
    echo -e "${CYAN}📊 Current Status:${NC}"
    echo ""
    pm2 list
    echo ""
    echo -e "${CYAN}📈 Quick Stats:${NC}"
    if [ -f "logs/bot-stats.json" ]; then
        cat logs/bot-stats.json | jq -r '
            .bots | to_entries | 
            map(select(.value.status == "running")) | 
            map("  ✅ \(.key): \(.value.status)") | 
            .[]
        ' 2>/dev/null || echo "  Stats file exists but couldn't parse"
    else
        echo "  ⚠️  No stats file found"
    fi
    echo ""
}

start_all() {
    echo -e "${GREEN}🚀 Starting all bots...${NC}"
    echo ""
    
    for bot in "${!BOTS[@]}"; do
        file="${BOTS[$bot]}"
        echo -e "${YELLOW}Starting $bot...${NC}"
        pm2 start "$file" --name "$bot" 2>/dev/null || pm2 restart "$bot" 2>/dev/null
    done
    
    echo ""
    echo -e "${GREEN}✅ All bots started!${NC}"
    pm2 save
    echo ""
}

stop_all() {
    echo -e "${RED}🛑 Stopping all bots...${NC}"
    echo ""
    pm2 stop all
    echo ""
    echo -e "${GREEN}✅ All bots stopped!${NC}"
    echo ""
}

restart_all() {
    echo -e "${YELLOW}🔄 Restarting all bots...${NC}"
    echo ""
    pm2 restart all
    echo ""
    echo -e "${GREEN}✅ All bots restarted!${NC}"
    echo ""
}

start_bot() {
    local bot=$1
    if [ -z "${BOTS[$bot]}" ]; then
        echo -e "${RED}❌ Unknown bot: $bot${NC}"
        echo -e "${YELLOW}Available bots: ${!BOTS[@]}${NC}"
        exit 1
    fi
    
    echo -e "${GREEN}🚀 Starting $bot...${NC}"
    pm2 start "${BOTS[$bot]}" --name "$bot" 2>/dev/null || pm2 restart "$bot"
    echo -e "${GREEN}✅ $bot started!${NC}"
}

stop_bot() {
    local bot=$1
    echo -e "${RED}🛑 Stopping $bot...${NC}"
    pm2 stop "$bot"
    echo -e "${GREEN}✅ $bot stopped!${NC}"
}

restart_bot() {
    local bot=$1
    echo -e "${YELLOW}🔄 Restarting $bot...${NC}"
    pm2 restart "$bot"
    echo -e "${GREEN}✅ $bot restarted!${NC}"
}

show_logs() {
    local bot=${1:-all}
    if [ "$bot" == "all" ]; then
        echo -e "${CYAN}📋 Showing logs for all bots (Ctrl+C to exit)${NC}"
        pm2 logs
    else
        echo -e "${CYAN}📋 Showing logs for $bot (Ctrl+C to exit)${NC}"
        pm2 logs "$bot"
    fi
}

show_stats() {
    echo -e "${CYAN}📊 Bot Statistics:${NC}"
    echo ""
    
    if [ ! -f "logs/bot-stats.json" ]; then
        echo -e "${RED}❌ Stats file not found${NC}"
        exit 1
    fi
    
    cat logs/bot-stats.json | jq -r '
        "╔════════════════════════════════════════════════════════╗",
        "║                   BOT STATISTICS                       ║",
        "╚════════════════════════════════════════════════════════╝",
        "",
        "📈 Aggregated Stats:",
        "  Total Profit: $\(.aggregated.totalProfit)",
        "  Total Scans: \(.aggregated.totalScans)",
        "  Successful Trades: \(.aggregated.successfulTrades)",
        "  Total Liquidations: \(.aggregated.totalLiquidations)",
        "",
        "🤖 Individual Bots:",
        (.bots | to_entries | map(
            if .value.status == "running" then
                "  ✅ \(.key | ascii_upcase):",
                "     Status: \(.value.status)",
                "     Profit: $\(.value.netProfit // 0)",
                if .key == "arbitrage" then
                    "     Opportunities: \(.value.opportunities // 0)",
                    "     Trades: \(.value.trades // 0)"
                elif .key == "liquidation" then
                    "     Scans: \(.value.totalScans // 0)",
                    "     Liquidations: \(.value.liquidations // 0)"
                elif .key == "jit" then
                    "     Swaps Detected: \(.value.swapsDetected // 0)",
                    "     Liquidity Provided: \(.value.liquidityProvided // 0)"
                elif .key == "yield" then
                    "     Positions: \(.value.positions // 0)",
                    "     Earned: $\(.value.earned // 0)"
                else
                    ""
                end,
                ""
            else
                "  ⏸️  \(.key | ascii_upcase): \(.value.status)",
                ""
            end
        ) | .[] | select(. != ""))
    '
}

cleanup() {
    echo -e "${YELLOW}🧹 Cleaning up...${NC}"
    echo ""
    
    # Clear old logs
    pm2 flush
    
    # Remove old PM2 processes
    pm2 delete all 2>/dev/null || true
    
    echo -e "${GREEN}✅ Cleanup complete!${NC}"
    echo ""
}

quick_fix() {
    echo -e "${YELLOW}🔧 Running quick fix...${NC}"
    echo ""
    
    # Kill any processes on port 3000
    echo "Killing processes on port 3000..."
    lsof -ti:3000 | xargs kill -9 2>/dev/null || true
    
    # Restart PM2 daemon
    echo "Restarting PM2 daemon..."
    pm2 kill
    sleep 2
    
    # Start all bots fresh
    echo "Starting all bots..."
    start_all
    
    echo ""
    echo -e "${GREEN}✅ Quick fix complete!${NC}"
    echo ""
}

show_help() {
    print_header
    echo -e "${CYAN}Usage:${NC} ./bot-manager.sh [command] [bot-name]"
    echo ""
    echo -e "${CYAN}Commands:${NC}"
    echo -e "  ${GREEN}status${NC}              Show current status of all bots"
    echo -e "  ${GREEN}start${NC}               Start all bots"
    echo -e "  ${GREEN}stop${NC}                Stop all bots"
    echo -e "  ${GREEN}restart${NC}             Restart all bots"
    echo -e "  ${GREEN}start <bot>${NC}         Start specific bot"
    echo -e "  ${GREEN}stop <bot>${NC}          Stop specific bot"
    echo -e "  ${GREEN}restart <bot>${NC}       Restart specific bot"
    echo -e "  ${GREEN}logs [bot]${NC}          Show logs (all or specific bot)"
    echo -e "  ${GREEN}stats${NC}               Show detailed statistics"
    echo -e "  ${GREEN}cleanup${NC}             Clean up and reset PM2"
    echo -e "  ${GREEN}fix${NC}                 Quick fix for common issues"
    echo -e "  ${GREEN}help${NC}                Show this help message"
    echo ""
    echo -e "${CYAN}Available Bots:${NC}"
    for bot in "${!BOTS[@]}"; do
        echo -e "  • ${YELLOW}$bot${NC}"
    done
    echo ""
    echo -e "${CYAN}Examples:${NC}"
    echo -e "  ./bot-manager.sh status"
    echo -e "  ./bot-manager.sh start"
    echo -e "  ./bot-manager.sh restart arbitrage"
    echo -e "  ./bot-manager.sh logs jit"
    echo -e "  ./bot-manager.sh stats"
    echo ""
}

# Main script
case "${1:-help}" in
    status)
        print_header
        show_status
        ;;
    start)
        print_header
        if [ -n "$2" ]; then
            start_bot "$2"
        else
            start_all
        fi
        ;;
    stop)
        print_header
        if [ -n "$2" ]; then
            stop_bot "$2"
        else
            stop_all
        fi
        ;;
    restart)
        print_header
        if [ -n "$2" ]; then
            restart_bot "$2"
        else
            restart_all
        fi
        ;;
    logs)
        show_logs "$2"
        ;;
    stats)
        print_header
        show_stats
        ;;
    cleanup)
        print_header
        cleanup
        ;;
    fix)
        print_header
        quick_fix
        ;;
    help|--help|-h)
        show_help
        ;;
    *)
        echo -e "${RED}❌ Unknown command: $1${NC}"
        echo ""
        show_help
        exit 1
        ;;
esac
