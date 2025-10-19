#!/bin/bash

# ===========================================
# PRODUCTION VERIFICATION SCRIPT
# ===========================================
# Verifies all test/demo code has been removed

echo "🔍 Verifying Production Cleanliness..."
echo "========================================"
echo ""

ERRORS=0

# Check for test flags in code
echo "1. Checking for test flags in code..."
if grep -r "DRY_RUN\|DEMO_MODE" --include="*.js" --include="*.cjs" . 2>/dev/null | grep -v node_modules | grep -v ".git" | grep -v ".env.test" | grep -v "PRODUCTION_SETUP" | grep -v "CLEANUP_SUMMARY" | grep -v "verify-production" > /dev/null; then
    echo "   ❌ FAIL: Found test flags in production code"
    grep -r "DRY_RUN\|DEMO_MODE" --include="*.js" --include="*.cjs" . 2>/dev/null | grep -v node_modules | grep -v ".git" | grep -v ".env.test" | grep -v "PRODUCTION_SETUP" | grep -v "CLEANUP_SUMMARY" | grep -v "verify-production"
    ERRORS=$((ERRORS + 1))
else
    echo "   ✅ PASS: No test flags in production code"
fi
echo ""

# Check .env for test flags
echo "2. Checking .env for test flags..."
if grep -E "DRY_RUN|DEMO|TEST_MODE|SIMULATION" .env > /dev/null 2>&1; then
    echo "   ❌ FAIL: Found test flags in .env"
    grep -E "DRY_RUN|DEMO|TEST_MODE|SIMULATION" .env
    ERRORS=$((ERRORS + 1))
else
    echo "   ✅ PASS: No test flags in .env"
fi
echo ""

# Check for PRIVATE_KEY
echo "3. Checking for PRIVATE_KEY..."
if grep -q "^PRIVATE_KEY=0x[0-9a-fA-F]\{64\}" .env; then
    echo "   ✅ PASS: Valid PRIVATE_KEY found"
elif grep -q "^PRIVATE_KEY=" .env; then
    echo "   ⚠️  WARN: PRIVATE_KEY exists but may be invalid"
else
    echo "   ❌ FAIL: No PRIVATE_KEY in .env"
    ERRORS=$((ERRORS + 1))
fi
echo ""

# Check for RPC URL
echo "4. Checking for POLYGON_RPC_URL..."
if grep -q "^POLYGON_RPC_URL=https://" .env; then
    echo "   ✅ PASS: POLYGON_RPC_URL configured"
else
    echo "   ❌ FAIL: No POLYGON_RPC_URL in .env"
    ERRORS=$((ERRORS + 1))
fi
echo ""

# Check .env.test exists
echo "5. Checking for separate test environment..."
if [ -f .env.test ]; then
    echo "   ✅ PASS: .env.test exists for testing"
else
    echo "   ⚠️  WARN: No .env.test file (optional)"
fi
echo ""

# Check documentation
echo "6. Checking documentation..."
if [ -f PRODUCTION_SETUP.md ]; then
    echo "   ✅ PASS: PRODUCTION_SETUP.md exists"
else
    echo "   ⚠️  WARN: No PRODUCTION_SETUP.md"
fi
echo ""

# Summary
echo "========================================"
if [ $ERRORS -eq 0 ]; then
    echo "✅ VERIFICATION PASSED"
    echo ""
    echo "Your production environment is clean!"
    echo "No test/demo code found."
    echo ""
    echo "Ready to run: npm start"
    exit 0
else
    echo "❌ VERIFICATION FAILED"
    echo ""
    echo "Found $ERRORS issue(s) that need attention."
    echo "Review the errors above and fix them."
    exit 1
fi
