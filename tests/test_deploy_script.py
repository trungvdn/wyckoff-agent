"""deploy/deploy.sh (docs/release.md#deploy-tự-động) chạy trên một repo git tạm với lệnh `docker` và `flock` giả:
không cần Docker, không gọi mạng. Kiểm tra deploy, bỏ qua khi không đổi, quay về bản trước khi không healthy và các
trường hợp từ chối (không đổi gì trên VM)."""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "deploy" / "deploy.sh"

FAKE_DOCKER = r"""#!/usr/bin/env bash
# docker giả: trạng thái nằm trong $FAKE_STATE
S=$FAKE_STATE
if [ "$1" = compose ]; then
  shift
  while [ $# -gt 0 ]; do
    case "$1" in -f|--project-directory) shift 2 ;; *) break ;; esac
  done
  case "$1" in
    ps) echo "id-${@: -1}" ;;
    up) tag=$(sed -n 's/^WYCKOFF_IMAGE_TAG=//p' .env | tail -n 1); tag=${tag:-main}
        echo "$tag" > "$S/running_tag"; echo "up $tag" >> "$S/calls" ;;
    logs) echo "log api" ;;
  esac
  exit 0
fi
case "$1" in
  inspect)
    fmt=$3; id=$4; tag=$(cat "$S/running_tag")
    case "$fmt" in *.Image*) echo "img-$tag"; exit 0 ;; esac
    case "$id" in
      id-cloudflared) echo running ;;
      *) if [ -f "$S/unhealthy_$tag" ]; then echo unhealthy; else echo healthy; fi ;;
    esac ;;
  pull) tag=${@: -1}; tag=${tag##*:}; [ ! -f "$S/missing_$tag" ] || exit 1; echo "pull $tag" >> "$S/calls" ;;
  run) img=${@: -3:1}; tag=${img##*:}; tag=${tag#img-}
       [ ! -f "$S/noschema_$tag" ] || exit 1
       if [ -f "$S/schema_$tag" ]; then cat "$S/schema_$tag"; else echo '{"auth":[1]}'; fi ;;
  image) ;;
esac
"""


def _bash() -> str | None:
    if os.name != "nt":
        return shutil.which("bash")
    git = shutil.which("git")   # bash của Git for Windows; System32\bash.exe là WSL, không dùng
    if git:   # <Git>\cmd\git.exe hoặc <Git>\mingw64\bin\git.exe
        for root in Path(git).resolve().parents[1:3]:
            cand = root / "bin" / "bash.exe"
            if cand.exists():
                return str(cand)
    return None


BASH = _bash()
pytestmark = pytest.mark.skipif(BASH is None or shutil.which("git") is None, reason="cần bash và git")


def _git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


class Vm:
    """Repo trên VM (clone của origin), cùng thư mục trạng thái của docker giả."""

    def __init__(self, tmp: Path) -> None:
        self.origin = tmp / "origin.git"
        self.app = tmp / "app"
        self.state = tmp / "state"
        self.bin = tmp / "bin"
        for d in (self.state, self.bin):
            d.mkdir()
        # sudo giả: ghi lệnh vào calls (nạp lại khóa từ Key Vault); có file sudo_fail thì lỗi
        fake_sudo = '#!/usr/bin/env bash\necho "sudo $*" >> "$FAKE_STATE/calls"\n[ ! -f "$FAKE_STATE/sudo_fail" ]\n'
        for name, body in (("docker", FAKE_DOCKER), ("flock", "#!/usr/bin/env bash\nexit 0\n"), ("sudo", fake_sudo)):
            path = self.bin / name
            path.write_bytes(body.encode())
            path.chmod(0o755)
        _git(tmp, "init", "-q", "--bare", "-b", "main", str(self.origin))
        _git(tmp, "clone", "-q", str(self.origin), str(self.app))
        (self.app / ".gitignore").write_bytes(b".env\n.deploy-history\n")
        (self.app / "README").write_bytes(b"v1\n")
        self.c1 = self.commit("v1")
        (self.app / ".env").write_bytes(b"WYCKOFF_AUTH_USER=admin\n")
        (self.state / "running_tag").write_text("main")

    def commit(self, msg: str) -> str:
        (self.app / "README").write_bytes(msg.encode() + b"\n")
        _git(self.app, "add", "-A")
        _git(self.app, "commit", "-q", "-m", msg)
        _git(self.app, "push", "-q", "origin", "HEAD:main")
        return _git(self.app, "rev-parse", "HEAD")

    def run(self, *args: str, now: str = "0900") -> subprocess.CompletedProcess[str]:
        env = {**os.environ, "WYCKOFF_APP_DIR": str(self.app), "FAKE_STATE": str(self.state),
               "WYCKOFF_DEPLOY_NOW": now, "WYCKOFF_DEPLOY_HEALTH_TIMEOUT": "6",
               "PATH": f"{self.bin}{os.pathsep}{os.environ['PATH']}"}
        out = subprocess.run([BASH, str(SCRIPT), *args], env=env, capture_output=True, text=True, encoding="utf-8")
        sys.stdout.write(out.stdout + out.stderr)
        return out

    @property
    def tag(self) -> str:
        lines = [ln for ln in (self.app / ".env").read_text().splitlines() if ln.startswith("WYCKOFF_IMAGE_TAG=")]
        return lines[-1].split("=", 1)[1] if lines else "main"

    @property
    def head(self) -> str:
        return _git(self.app, "rev-parse", "HEAD")

    def calls(self) -> list[str]:
        path = self.state / "calls"
        return path.read_text().splitlines() if path.exists() else []


@pytest.fixture
def vm(tmp_path, monkeypatch):
    for key in ("GIT_DIR", "GIT_WORK_TREE"):
        monkeypatch.delenv(key, raising=False)
    # Không dựa vào cấu hình git của máy: runner CI không có user.name, user.email; máy cá nhân có thể bật gpgsign
    empty = tmp_path / "gitconfig"
    empty.write_bytes(b"")
    for key, value in {"GIT_CONFIG_GLOBAL": str(empty), "GIT_CONFIG_NOSYSTEM": "1",
                       "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
                       "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"}.items():
        monkeypatch.setenv(key, value)
    v = Vm(tmp_path)
    # Commit mới trên origin/main, VM vẫn ở c1
    v.c2 = v.commit("v2")
    _git(v.app, "reset", "-q", "--hard", v.c1)
    return v


def test_deploy_dua_repo_va_tag_ve_dung_commit(vm):
    out = vm.run(vm.c2[:7])
    assert out.returncode == 0
    assert vm.head == vm.c2
    assert vm.tag == f"sha-{vm.c2[:7]}"
    assert f"up sha-{vm.c2[:7]}" in vm.calls()
    assert "\tok\t" in (vm.app / ".deploy-history").read_text()
    assert _git(vm.app, "status", "--porcelain", "--untracked-files=no") == ""


def test_nap_lai_khoa_truoc_khi_tao_container(vm):
    """Compose mới có thể mount file khóa mới: lấy lại khóa từ Key Vault sau checkout, trước `dc up`."""
    assert vm.run(vm.c2[:7]).returncode == 0
    calls = vm.calls()
    refresh = "sudo -n systemctl restart wyckoff-secrets.service"
    assert refresh in calls
    assert calls.index(refresh) < calls.index(f"up sha-{vm.c2[:7]}")


def test_nap_lai_khoa_loi_van_deploy(vm):
    (vm.state / "sudo_fail").write_text("")
    out = vm.run(vm.c2[:7])
    assert out.returncode == 0
    assert "không nạp lại được khóa" in out.stdout
    assert f"up sha-{vm.c2[:7]}" in vm.calls()


def test_main_lay_commit_moi_nhat(vm):
    assert vm.run("main").returncode == 0
    assert vm.head == vm.c2


def test_chay_lai_cung_ban_khong_lam_gi(vm):
    assert vm.run(vm.c2).returncode == 0
    before = vm.calls()
    out = vm.run(vm.c2)
    assert out.returncode == 0 and "không có gì đổi" in out.stdout
    assert vm.calls() == before


def test_khong_healthy_thi_quay_ve_ban_truoc(vm):
    (vm.state / f"unhealthy_sha-{vm.c2[:7]}").touch()
    out = vm.run(vm.c2)
    assert out.returncode == 1
    assert vm.head == vm.c1 and vm.tag == "main"
    assert vm.calls()[-1] == "up main"
    assert "\trollback\t" in (vm.app / ".deploy-history").read_text()


def _unchanged(vm, out) -> None:
    assert out.returncode == 2, out.stdout
    assert "TỪ CHỐI" in out.stdout
    assert vm.head == vm.c1 and vm.tag == "main"
    assert not [c for c in vm.calls() if c.startswith("up")]


def test_tu_choi_khi_ban_moi_co_migration(vm):
    (vm.state / f"schema_sha-{vm.c2[:7]}").write_text('{"auth":[1,2]}')
    _unchanged(vm, vm.run("--block-migrations", vm.c2))
    # Không có cờ thì vẫn deploy (deploy tay)
    assert vm.run(vm.c2).returncode == 0


def test_khong_co_migration_thi_tu_deploy(vm):
    assert vm.run("--block-migrations", vm.c2).returncode == 0
    assert vm.head == vm.c2


def test_image_dang_chay_chua_co_manifest_thi_tu_choi(vm):
    (vm.state / "noschema_main").touch()
    _unchanged(vm, vm.run("--block-migrations", vm.c2))


def test_tu_choi_trong_khung_quet_va_canh_bao(vm):
    _unchanged(vm, vm.run(vm.c2, now="1615"))
    assert vm.run("--force", vm.c2, now="1615").returncode == 0


def test_tu_choi_commit_khong_nam_tren_main(vm):
    _git(vm.app, "checkout", "-q", "-b", "nhanh-khac")
    (vm.app / "README").write_bytes(b"khac\n")
    _git(vm.app, "commit", "-q", "-am", "khac")
    other = _git(vm.app, "rev-parse", "HEAD")
    _git(vm.app, "checkout", "-q", "main")
    _unchanged(vm, vm.run(other))


def test_tu_choi_ten_commit_sai_dang(vm):
    _unchanged(vm, vm.run("HEAD~1"))
    _unchanged(vm, vm.run("abc"))


def test_tu_choi_khi_file_tren_vm_bi_sua_tay(vm):
    (vm.app / "README").write_bytes(b"sua tay\n")
    out = vm.run(vm.c2)
    assert out.returncode == 2 and "sửa tay" in out.stdout
    assert vm.tag == "main"


def test_tu_choi_khi_chua_co_image(vm):
    (vm.state / f"missing_sha-{vm.c2[:7]}").touch()
    _unchanged(vm, vm.run(vm.c2))


def test_deploy_script_co_quyen_chay_trong_git():
    """docs/release.md chạy thẳng `deploy/deploy.sh main` trên VM: file phải có bit chạy trong git (mode 100755).
    Commit từ Windows dễ mất bit này, VM báo `Permission denied`."""
    out = subprocess.run(["git", "ls-files", "-s", "deploy/deploy.sh"], cwd=ROOT, capture_output=True, text=True, check=True)
    assert out.stdout.split()[0] == "100755", "chạy: git update-index --chmod=+x deploy/deploy.sh"
