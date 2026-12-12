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


def test_phong_ban_co_dev_marketing_du_lieu_va_duong_noi_hop_le():
    meta = server.meta()
    ids = [d["id"] for d in meta["departments"]]
    assert ids == ["dev", "marketing", "data"]
    agents = {a["id"] for d in meta["departments"] for a in d["agents"]}
    assert {"main", "gh", "engine-reviewer", "security-reviewer", "ui-ux-reviewer"} <= agents
    ends = agents | {"you"} | {f"dept:{i}" for i in ids}
    assert all(e["from"] in ends and e["to"] in ends for e in meta["edges"])
    # Phòng chưa có agent thật thì mọi đường nối vào đó là luồng dự kiến.
    live = {a["id"] for d in meta["departments"] if d["live"] for a in d["agents"]}
    assert all(e.get("planned") for e in meta["edges"] if e["to"] not in live and e["to"] != "dept:dev")


def test_kiem_tra_lenh_dieu_phoi():
    ok, error = server.validate_command({"target_dept": "marketing", "target_agent": "mkt-kpi",
                                         "action": "dispatch", "prompt": "  Tổng hợp tuần  ", "session": "abc-1"})
    assert error == "" and ok == {"dept": "marketing", "agent": "mkt-kpi", "action": "dispatch",
                                  "prompt": "Tổng hợp tuần", "session": "abc-1"}
    assert server.validate_command({"target_dept": "dev", "action": "pause"})[0]["session"] == "dieu-phoi"
    bad = [
        [],
        {"target_dept": "dev", "action": "xoa"},
        {"target_dept": "khac", "action": "pause"},
        {"target_dept": "dev", "target_agent": "mkt-kpi", "action": "pause"},
        {"target_dept": "dev", "target_agent": "gh", "action": "pause"},
        {"target_dept": "dev", "action": "dispatch", "prompt": "   "},
        {"target_dept": "dev", "action": "request", "prompt": "x" * 501},
    ]
    for body in bad:
        assert server.validate_command(body)[0] is None, body


def test_ghi_lenh_vao_hang_doi_va_log(tmp_path):
    log, commands = tmp_path / "events.jsonl", tmp_path / "commands.jsonl"
    command, _ = server.validate_command({"target_dept": "dev", "target_agent": "main", "action": "request",
                                          "prompt": "Thêm test", "session": "s1"})
    row = server.record_command(command, log, commands, 100.0)
    queued = json.loads(commands.read_text(encoding="utf-8"))
    assert queued["id"] == row["id"] and queued["status"] == "queued" and queued["prompt"] == "Thêm test"
    events, _ = server.read_events(log, 0)
    assert events == [{"t": 100.0, "s": "s1", "e": "Command", "a": None, "at": None, "id": row["id"],
                       "dept": "dev", "target": "main", "action": "request", "d": "Thêm test"}]


def _serve(tmp_path, monkeypatch):
    import threading
    from http.server import ThreadingHTTPServer

    log = tmp_path / "events.jsonl"
    log.write_bytes(b'{"t":1,"s":"s1","e":"UserPromptSubmit","d":"a"}\n')
    monkeypatch.setattr(server.Handler, "log_file", log)
    monkeypatch.setattr(server.Handler, "command_file", tmp_path / "commands.jsonl")
    monkeypatch.setattr(server, "SSE_TICK", 0.05)
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, log


def _post(port, body, headers=None):
    import http.client

    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    conn.request("POST", "/api/command", body=body,
                 headers={"Content-Type": "application/json", **(headers or {})})
    response = conn.getresponse()
    data = json.loads(response.read() or b"{}")
    conn.close()
    return response.status, data


def test_api_lenh_chan_nguon_la_va_nhan_lenh_hop_le(tmp_path, monkeypatch):
    httpd, log = _serve(tmp_path, monkeypatch)
    port = httpd.server_address[1]
    try:
        body = json.dumps({"target_dept": "dev", "target_agent": "main", "action": "approve"})
        assert _post(port, body, {"Origin": "https://evil.example"})[0] == 403
        assert _post(port, body, {"Content-Type": "text/plain"})[0] == 415
        assert _post(port, "khong phai json")[0] == 400
        status, data = _post(port, body, {"Origin": f"http://127.0.0.1:{port}"})
        assert status == 200 and data["queued"] is True
        assert (tmp_path / "commands.jsonl").exists()
        assert server.read_events(log, 0)[0][-1]["e"] == "Command"
    finally:
        httpd.shutdown()


def test_sse_day_su_kien_cu_roi_su_kien_moi(tmp_path, monkeypatch):
    import http.client

    httpd, log = _serve(tmp_path, monkeypatch)
    conn = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
    try:
        conn.request("GET", "/events?offset=0", headers={"Accept": "text/event-stream"})
        response = conn.getresponse()
        assert response.getheader("Content-Type").startswith("text/event-stream")

        def message():
            fields = {}
            while (line := response.fp.readline().decode("utf-8").rstrip("\n")) != "":
                key, _, value = line.partition(": ")
                fields[key] = value
            return fields

        assert message()["event"] == "meta"
        first = message()
        assert [e["e"] for e in json.loads(first["data"])["events"]] == ["UserPromptSubmit"]
        with log.open("ab") as file:
            file.write(b'{"t":2,"s":"s1","e":"Stop"}\n')
        second = message()
        assert [e["e"] for e in json.loads(second["data"])["events"]] == ["Stop"]
        assert int(second["id"]) == log.stat().st_size
    finally:
        conn.close()
        httpd.shutdown()


def test_events_khong_co_accept_sse_van_tra_json(tmp_path, monkeypatch):
    import http.client

    httpd, _ = _serve(tmp_path, monkeypatch)
    conn = http.client.HTTPConnection("127.0.0.1", httpd.server_address[1], timeout=5)
    try:
        conn.request("GET", "/events?offset=0")
        data = json.loads(conn.getresponse().read())
        assert [e["e"] for e in data["events"]] == ["UserPromptSubmit"] and data["offset"] > 0
    finally:
        conn.close()
        httpd.shutdown()
