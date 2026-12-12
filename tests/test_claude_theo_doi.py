"""Hook ghi sự kiện agent và máy chủ trang theo dõi: chỉ làm việc với file tạm."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


hook = _load("claude_theo_doi", ROOT / ".claude" / "hooks" / "theo_doi.py")
server = _load("theo_doi_agent", ROOT / "scripts" / "theo_doi_agent.py")


def event(name, **data):
    return hook.to_event({"hook_event_name": name, "session_id": "s1", **data}, 100.0)


def test_khong_ghi_nguyen_cau_lenh():
    got = event("PreToolUse", tool_name="Bash", tool_input={"command": "psql postgres://u:matkhau@h/db"})
    assert got["d"] == ""
    assert "matkhau" not in json.dumps(got)


def test_chi_ghi_ten_file_va_mo_ta():
    got = event("PreToolUse", tool_name="Edit", tool_input={"file_path": r"C:\a\b\app.py", "new_string": "bí mật"})
    assert got["d"] == "app.py"
    assert "bí mật" not in json.dumps(got, ensure_ascii=False)


def test_goi_subagent_ghi_loai():
    got = event("PreToolUse", tool_name="Agent",
                tool_input={"subagent_type": "engine-reviewer", "description": "Soát engine", "prompt": "dài"})
    assert (got["type"], got["d"]) == ("engine-reviewer", "Soát engine")


def test_ket_luan_lay_dong_cuoi():
    got = event("SubagentStop", agent_id="a1", last_assistant_message="KẾT LUẬN: PASS | FAIL\n...\nKẾT LUẬN: FAIL")
    assert got["verdict"] == "FAIL"
    handback = event("PreToolUse", tool_name="SubagentHandback", tool_input={"report": "KẾT LUẬN: PASS"})
    assert handback["verdict"] == "PASS"


def test_ghi_cau_hoi_cho_nguoi_dung():
    hoi = "Bạn duyệt kế hoạch này không?"
    assert event("Stop", last_assistant_message=f"Kế hoạch...\n\n{hoi}")["q"] == hoi
    assert event("Stop", last_assistant_message="Đã xong.")["q"] == ""


def test_xin_quyen_va_mo_pr_khong_lo_cau_lenh():
    ask = event("PermissionRequest", tool_name="Bash", tool_input={"command": "rm x", "description": "Xóa file tạm"})
    assert ask["d"] == "Xóa file tạm"
    pr = event("PreToolUse", tool_name="Bash", tool_input={"command": "gh pr create --title bimat"})
    assert pr["pr"] is True and "bimat" not in json.dumps(pr)


def test_hook_khong_in_gi_va_khong_loi(tmp_path):
    def run(payload):
        return subprocess.run(
            [sys.executable, str(ROOT / ".claude" / "hooks" / "theo_doi.py")], input=payload, capture_output=True,
            check=True, env={"CLAUDE_PROJECT_DIR": str(tmp_path / ".claude" / "worktrees" / "x"), "SYSTEMROOT": "C:\\Windows"},
        ).stdout

    assert run(b'{"hook_event_name":"Stop","session_id":"s1"}') == b""
    assert run(b"khong phai json") == b""
    lines = (tmp_path / ".claude" / "theo-doi" / "events.jsonl").read_text(encoding="utf-8").splitlines()
    assert [json.loads(x)["e"] for x in lines] == ["Stop"]


def test_doc_tiep_tu_vi_tri_cu(tmp_path):
    path = tmp_path / "events.jsonl"
    assert server.read_events(path, 0) == ([], 0)
    path.write_bytes(b'{"e":"a"}\n{"e":"b')
    events, offset = server.read_events(path, 0)
    assert [x["e"] for x in events] == ["a"]
    with path.open("ab") as file:
        file.write(b'"}\n')
    assert [x["e"] for x in server.read_events(path, offset)[0]] == ["b"]
    assert [x["e"] for x in server.read_events(path, 10_000)[0]] == ["a", "b"]
