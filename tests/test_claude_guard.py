"""Hook chặn lệnh của đội agent (.claude/hooks/guard.py): chỉ so chuỗi, không chạy lệnh nào."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

GUARD = Path(__file__).resolve().parents[1] / ".claude" / "hooks" / "guard.py"
spec = importlib.util.spec_from_file_location("claude_guard", GUARD)
guard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(guard)


@pytest.fixture(autouse=True)
def feature_branch(monkeypatch):
    monkeypatch.setattr(guard, "_current_branch", lambda cwd: "feat/thu")


def decision(command):
    result = guard.check_command(command)
    return result[0] if result else None


@pytest.mark.parametrize("command", [
    "git push origin main",
    "git push -u origin HEAD:main",
    "git push origin feat/thu:refs/heads/main",
    "git -C /tmp/repo push origin main",
    "git push --force origin feat/thu",
    "git push -f",
    "git push --force-with-lease",
    "git push origin +feat/thu",
    "git push --all origin",
    "git switch main && git push",
    "pytest -q; git push origin main",
    "git status\ngit push origin main",
    'bash -c "git push origin main"',
    "gh pr merge 12 --squash",
    "gh -R a/b pr merge 12",
    "gh api -X PUT repos/a/b/pulls/12/merge",
])
def test_deny(command):
    assert decision(command) == guard.DENY


@pytest.mark.parametrize("command", [
    "gh workflow run deploy.yml -f commit=abc1234",
    "deploy/deploy.sh main",
    "bash deploy/deploy.sh main",
    "ssh azureuser@host uptime",
    "scp a.txt azureuser@host:/tmp",
    "python scripts/sync_cache.py --host azureuser@host",
    r"python scripts\sync_course.py --host=azureuser@host",
    "python scripts/push_macro_summary.py --host azureuser@host",
    "az vm deallocate -g rg -n vm",
    "az postgres flexible-server stop -g rg -n s",
])
def test_ask(command):
    assert decision(command) == guard.ASK


@pytest.mark.parametrize("command", [
    "git push",
    "git push -u origin chore/doi-agent",
    "git push origin HEAD",
    "git push origin feat/main-menu",
    "git switch -c fix/loi && git push -u origin HEAD",
    'git commit -m "docs: cấm git push origin main"',
    "git commit -F - <<'EOF'\ngit push origin main\nEOF",
    "git commit -m @'\ngh pr merge\n'@",
    "gh pr create --base main --title x",
    "gh pr view 12",
    "python scripts/sync_cache.py --host azureuser@host --dry-run",
    "python scripts/sync_cache.py --no-upload",
    "az vm show -g rg -n vm",
    "az account show",
    "deploy/deploy.sh --status",
    "grep -n deploy.sh docs/release.md",
])
def test_allow(command):
    assert decision(command) is None


@pytest.mark.parametrize("command", ["git push", "git push origin", "git push origin HEAD"])
def test_push_while_on_main(monkeypatch, command):
    monkeypatch.setattr(guard, "_current_branch", lambda cwd: "main")
    assert decision(command) == guard.DENY


def run_hook(command):
    payload = {"tool_name": "Bash", "tool_input": {"command": command}, "cwd": str(GUARD.parent)}
    return subprocess.run(
        [sys.executable, str(GUARD)], input=json.dumps(payload).encode("utf-8"), capture_output=True, check=True
    ).stdout


def test_hook_output():
    output = json.loads(run_hook("gh pr merge 1"))["hookSpecificOutput"]
    assert output["permissionDecision"] == "deny"
    assert output["permissionDecisionReason"]
    assert run_hook("ls -la") == b""
