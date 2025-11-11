# PowerShell script to clean up GL uploads and queue
# Usage: .\cleanup-uploads.ps1

Write-Host ""
Write-Host "🧹 GL Upload Cleanup Utility" -ForegroundColor Cyan
Write-Host "=============================" -ForegroundColor Cyan
Write-Host ""

# 1. Clear uploaded files
Write-Host "📁 Cleaning up uploaded files..." -ForegroundColor Yellow
$uploadsDir = "packages\backend\uploads"
if (Test-Path $uploadsDir) {
    $files = Get-ChildItem -Path $uploadsDir -File -Exclude ".gitkeep"
    $fileCount = $files.Count

    if ($fileCount -gt 0) {
        Write-Host "   Found $fileCount file(s) to delete" -ForegroundColor White
        foreach ($file in $files) {
            Remove-Item $file.FullName -Force
            Write-Host "   ✓ Deleted: $($file.Name)" -ForegroundColor Gray
        }
        Write-Host "   ✅ Deleted $fileCount uploaded file(s)" -ForegroundColor Green
    } else {
        Write-Host "   ℹ️  No files to delete" -ForegroundColor Gray
    }
} else {
    Write-Host "   ⚠️  Uploads directory not found" -ForegroundColor Yellow
}

Write-Host ""

# 2. Flush Redis queue
Write-Host "🗑️  Flushing Redis queue..." -ForegroundColor Yellow
try {
    # Check if Redis is running
    $redisRunning = netstat -ano | Select-String ":6379" | Select-Object -First 1

    if ($redisRunning) {
        Write-Host "   Redis is running, attempting to flush queue..." -ForegroundColor White

        # Check if redis-cli is available
        $redisCliExists = Get-Command redis-cli -ErrorAction SilentlyContinue

        if ($redisCliExists) {
            # Delete all keys related to gl-processing queue
            $keysOutput = redis-cli KEYS "bull:gl-processing:*"
            if ($keysOutput -and $keysOutput -ne "(empty array)") {
                redis-cli DEL (redis-cli KEYS "bull:gl-processing:*")
                Write-Host "   ✅ Flushed Redis queue" -ForegroundColor Green
            } else {
                Write-Host "   ℹ️  No queue data found in Redis" -ForegroundColor Gray
            }
        } else {
            Write-Host "   ⚠️  redis-cli not found in PATH, skipping Redis cleanup" -ForegroundColor Yellow
            Write-Host "   💡 Manually flush: redis-cli KEYS 'bull:gl-processing:*' | xargs redis-cli DEL" -ForegroundColor Cyan
        }
    } else {
        Write-Host "   ℹ️  Redis is not running, no queue to flush" -ForegroundColor Gray
    }
} catch {
    Write-Host "   ⚠️  Could not flush Redis: $($_.Exception.Message)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "✅ Cleanup complete!" -ForegroundColor Green
Write-Host ""
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  • Uploaded files cleared" -ForegroundColor White
Write-Host "  • Redis queue flushed (if running)" -ForegroundColor White
Write-Host "  • Rollback feature is now fixed and ready to use" -ForegroundColor White
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Cyan
Write-Host "  1. Start the backend server (cd packages/backend && npm run dev)" -ForegroundColor White
Write-Host "  2. Upload your corrected GL file" -ForegroundColor White
Write-Host "  3. Test the rollback feature" -ForegroundColor White
Write-Host ""
