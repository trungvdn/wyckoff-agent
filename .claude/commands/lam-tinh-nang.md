---
description: Đội agent làm một tính năng hoặc sửa lỗi từ kế hoạch tới PR (lập kế hoạch chờ duyệt, code, test, reviewer soát, sửa tối đa 3 vòng, mở PR; không merge, không deploy)
argument-hint: <yêu cầu, số dòng roadmap hoặc mô tả lỗi>
---

# /lam-tinh-nang

Yêu cầu của người dùng: **$ARGUMENTS**

Bạn là điều phối viên và là **agent duy nhất viết code**. Reviewer chỉ đọc. Tuân theo `CLAUDE.md` và `.claude/rules/`.

## 0. Mở trang theo dõi

Chạy ngay, trước mọi việc khác:

```bash
python scripts/theo_doi_agent.py --mo
```

Lệnh tự thoát ngay. Lỗi thì ghi một dòng và làm tiếp: trang theo dõi không bắt buộc.

## 1. Kế hoạch (dừng chờ duyệt)

Đọc code liên quan, không sửa gì. Viết kế hoạch ngắn: việc sẽ làm, file sẽ đổi, test sẽ thêm hoặc chạy, rủi ro, việc
không làm. Có giao diện mới thì kèm mockup. Nói rõ: **duyệt kế hoạch là đồng ý commit, push nhánh và mở PR**.
Kết thúc lượt bằng đúng câu `Bạn duyệt kế hoạch này không?` ở dòng cuối và chờ người dùng duyệt. Chưa được duyệt thì không viết code.

## 2. Nhánh và nơi làm

- Phiên đang ở worktree riêng thì dùng luôn, đổi tên nhánh `claude/...` thành `<loại>/<mô-tả>`.
- Phiên đang ở thư mục chính thì tạo worktree, không đụng các thay đổi dở dang ở đó:
  ```bash
  git fetch origin main
  git worktree add .claude/worktrees/<mô-tả> -b <loại>/<mô-tả> origin/main
  ```
  Mọi lệnh và đường dẫn sau đó nằm trong worktree này. Worktree mới không có `.env`, `cache/`, `web/node_modules`: sửa
  `web/` thì chạy `npm ci` trong `web/` trước.

## 3. Code và tự kiểm tra

- Code kèm test và tài liệu của đúng phạm vi đã duyệt. Phát sinh ngoài kế hoạch thì ghi lại để báo, không tự làm.
- Chạy `pytest -q` cho các file test của vùng đã đổi. Sửa `web/` thì `npm run typecheck && npm run lint` trong `web/`.
- Không chạy `python scripts/check.py`.

## 4. Soát

Chọn reviewer theo file đã đổi, gọi **song song trong một lượt** bằng Agent tool. Người dùng gọi lệnh này là đồng ý dùng
subagent.

| File đã đổi | `subagent_type` |
|---|---|
| `wyckoff/detectors/`, `indicators/`, `backtest/`, `pipeline.py`, `phases*.py`, `revision.py`, `stages.py`, `evidence.py`, `strength.py`, `market.py`, `config.py`, `config/*.yaml` | `engine-reviewer` |
| `wyckoff/web/`, `db.py`, `sealed.py`, `migrate.py`, `billing.py`, `payments.py`, `access.py`, `portfolio.py`, `paper/`, `dnse*.py`, `broker.py`, `alerts.py`, `alert_channels.py`, `notifications.py`, `contests.py`, `leagues.py`, script có tác động ra ngoài | `security-reviewer` |
| `web/` | `ui-ux-reviewer` (chụp ảnh theo Bước 2 của `/build-and-verify`) |

Trong prompt đưa: yêu cầu, kế hoạch đã duyệt, đường dẫn worktree, danh sách file đã đổi. Không đưa nhận định của bạn về
việc code đã đúng.

Không khớp hàng nào (chỉ tài liệu, script nội bộ) thì bỏ qua bước này và nói rõ trong báo cáo.

## 5. Sửa, tối đa 3 vòng

**Chờ đủ báo cáo của mọi reviewer đã gọi trong vòng rồi mới sửa.** Reviewer dùng chung worktree: sửa file khi còn reviewer
đang chạy thì nó đọc phải code đổi giữa chừng. Trong lúc chờ không sửa, không commit, không chuyển nhánh.

Có reviewer kết luận FAIL thì sửa đúng các lỗi đã nêu, chạy lại bước 3, gọi lại **chỉ** reviewer đã FAIL và yêu cầu chỉ
kiểm các lỗi đó cùng chỗ vừa sửa. Cho là reviewer nêu sai thì ghi lý do, không sửa, và báo cho người dùng. Sau 3 vòng vẫn
FAIL thì dừng, không mở PR, báo các lỗi còn lại.

## 6. Mở PR

- Chỉ khi mọi reviewer PASS và test xanh.
- Commit đúng các file của việc này (không `git add -A` ở thư mục chính), push nhánh, `gh pr create` vào `main`.
  Thân PR: thay đổi, cách đã kiểm tra, kết luận từng reviewer, việc chưa kiểm.
- **Không merge, không deploy, không push vào `main`.**

## 7. Báo cáo

Link PR, số vòng soát, kết luận từng reviewer, test đã chạy, việc chưa kiểm, việc phát sinh ngoài phạm vi.
