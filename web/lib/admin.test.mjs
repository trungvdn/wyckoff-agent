// Phần tính của trang quản trị (/quan-tri): chuỗi ngày, thang trục, bộ lọc, Cần xử lý, hạn mới khi gia hạn.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, axisTicks, buildQueue, countByDay, daySeries, grantEnd, hoursLeft, initials, logGroup, matchUser, parseDays } from "./admin.ts";

test("chuỗi ngày liên tục, ngày không có số là 0, qua năm mới", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  const s = daySeries("2026-12-30", 3, countByDay(["2026-12-31T23:50:00+07:00", "2026-12-31T00:10:00+07:00", null]));
  assert.deepEqual(s, [{ day: "2026-12-30", value: 0 }, { day: "2026-12-31", value: 2 }, { day: "2027-01-01", value: 0 }]);
});

test("mốc trục phủ hết giá trị lớn nhất, số đếm có bước nguyên", () => {
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.deepEqual(axisTicks(1, true), [0, 1]);
  assert.deepEqual(axisTicks(7, true), [0, 2, 4, 6, 8]);
  for (const max of [0.0123, 1.7, 3, 11, 790_000, 4_345_000]) {
    const t = axisTicks(max);
    assert.ok(t.at(-1) >= max * 0.999999, `${max}`);
    assert.ok(t.length >= 2 && t.length <= 5, `${max}: ${t}`);
  }
});

const user = (login, status, plan = "none") => ({ login, email: login, status, plan: { status: plan } });

test("lọc tài khoản theo trạng thái, gói và email", () => {
  const u = user("Linh.Do@example.com", "active", "expiring");
  assert.ok(matchUser(u, "all") && matchUser(u, "active") && matchUser(u, "expiring", " linh "));
  assert.ok(!matchUser(u, "locked") && !matchUser(u, "all", "tuan"));
  assert.equal(initials(u.login), "LD");
  assert.equal(initials("admin"), "AD");
});

test("giờ còn lại tới hạn phản hồi", () => {
  const now = "2026-12-31T03:00:00Z";   // 10:00 giờ Việt Nam
  assert.equal(hoursLeft("2026-12-31T01:00:00+07:00", 24, now), 15);
  assert.equal(hoursLeft("2026-12-30T09:55:00+07:00", 24, now), -1);
  assert.equal(hoursLeft("2026-12-30T10:00:00+07:00", 24, now), 1);
});

test("Cần xử lý: góp ý quá hạn, giải chờ duyệt, mã mời, góp ý còn hạn", () => {
  const fb = (id, created_at, overdue, status = "new") => ({ id, created_at, overdue, status });
  const q = buildQueue(
    [fb(3, "2026-12-31T08:00:00+07:00", false), fb(2, "2026-12-29T08:00:00+07:00", true), fb(1, "2026-12-28T08:00:00+07:00", true), fb(4, "2026-12-20T08:00:00+07:00", false, "ack")],
    [{ code: "A", status: "awarded" }, { code: "B", status: "review" }],
    [{ id: 9, status: "pending" }, { id: 8, status: "approved" }, { id: 7, status: "waitlist" }],
  );
  assert.deepEqual(q.map((x) => x.item.id ?? x.item.code), [1, 2, "B", 9, 3]);
});

test("nhóm nhật ký", () => {
  assert.deepEqual(["grant", "unlock", "invite_reject", "feedback_status", "contest_reveal"].map(logGroup), ["grant", "account", "invite", "feedback", "contest"]);
});

test("hạn mới nối tiếp khi còn hạn, tính từ hôm nay khi đã hết", () => {
  assert.deepEqual(grantEnd("2026-12-31", "2026-12-31", 30), { end: "2027-01-30", continues: true });
  assert.deepEqual(grantEnd("2026-12-30", "2026-12-31", 30), { end: "2027-01-29", continues: false });
  assert.deepEqual(grantEnd(null, "2026-12-31", 1), { end: "2026-12-31", continues: false });
  assert.deepEqual(["30", " 1 ", "3650", "0", "3651", "1.5", "", "abc"].map(parseDays), [30, 1, 3650, null, null, null, null, null]);
});
