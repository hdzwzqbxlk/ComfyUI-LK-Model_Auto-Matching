"""回归测试：应用修复后立即消除 missing-model 红框（前端行为测试）。

用 Node.js 在沙箱中加载真实的 js/auto_matcher.js，对 applyFixes 做行为断言。
测试逻辑见 tests/apply_fixes_harness.js。
"""

import shutil
import subprocess
import sys
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
HARNESS = PROJECT_ROOT / "tests" / "apply_fixes_harness.js"


@pytest.mark.skipif(shutil.which("node") is None, reason="未安装 Node.js")
def test_apply_fixes_clears_missing_model_state_immediately() -> None:
    """应用本地修复应登记选项、写回值并触发前端重扫。"""
    result = subprocess.run(
        ["node", str(HARNESS)],
        cwd=str(PROJECT_ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=30,
        check=False,
    )
    assert "ALL_TESTS_PASSED" in result.stdout, (
        f"applyFixes 行为测试未通过。\nstdout:\n{result.stdout}\nstderr:\n{result.stderr}"
    )
    assert result.returncode == 0, (
        f"applyFixes 行为测试退出码非 0。\nstdout:\n{result.stdout}\nstderr:\n{result.stderr}"
    )


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q"]))
