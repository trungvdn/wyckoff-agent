# Luồng dữ liệu biểu đồ cổ phiếu

Cập nhật: 20/11/2026. Tài liệu này mô tả đường đi của một cây nến, từ DNSE tới biểu đồ ở `/co-phieu/[symbol]`: lấy
giá, lưu cache, đưa lên server, phân tích, dựng view model, gọi API, vẽ trên trình duyệt; thêm nhánh nến realtime
(#70). Chi tiết từng phần ở các tài liệu dẫn cuối mỗi mục.

## Toàn cảnh

```mermaid
flowchart LR
    subgraph SRC["1. Nguồn giá"]
        DNSE["DNSE Open API<br/>GET /price/ohlc 1D"]
        VN["vnstock 6<br/>(dự phòng)"]
    end

    subgraph LOCAL["2. Máy cá nhân"]
        GET["get_ohlcv<br/>wyckoff/data/loader.py"]
        CSV[("cache/&lt;MÃ&gt;_1D.csv")]
        SYNC["sync_cache.py<br/>khoảng 15:30"]
    end

    subgraph SERVER["3. API FastAPI (máy cá nhân hoặc VM Azure)"]
        LOAD["load_ohlcv<br/>1W gộp từ 1D"]
        ANA["analyze<br/>wyckoff/pipeline.py"]
        VIEW["build_view<br/>wyckoff/web/viewmodel.py"]
        STORE["AnalysisStore<br/>RAM, TTL 300 giây"]
        API["GET /api/analysis/&lt;MÃ&gt;?tf="]
    end

    subgraph WEB["4. Next.js"]
        PAGE["page.tsx (server)<br/>getAnalysis"]
        CHART["ProChart<br/>lightweight-charts"]
    end

    DNSE --> GET
    VN -. "DNSE lỗi" .-> GET
    GET --> CSV
    CSV --> SYNC
    SYNC -- "scp CSV" --> CSV2[("cache/ trên VM<br/>WYCKOFF_OFFLINE=1")]
    CSV --> LOAD
    CSV2 --> LOAD
    LOAD --> ANA --> VIEW --> STORE --> API
    API -- "rewrite /api/*" --> PAGE --> CHART

    RT["Nến realtime #70<br/>DNSE WebSocket"] -. "mỗi 3 giây, chỉ admin" .-> CHART
```

Bốn chặng chính, đánh số như sơ đồ:

1. **Nguồn giá:** nến ngày đã điều chỉnh, giá nghìn đồng.
2. **Máy cá nhân:** tải phần mới, nối vào `cache/`, đẩy CSV lên VM.
3. **API:** đọc CSV, phân tích, dựng view model, giữ trong RAM.
4. **Next.js:** trang server gọi API, component client vẽ.

Nến realtime đi đường riêng, không qua cache và phân tích.

## 1. Nguồn giá

| Nguồn | Khi nào dùng | Module |
|---|---|---|
| DNSE `GET /price/ohlc`, khung `1D` | `data.provider: dnse` trong `config/v3.yaml`: dashboard, `sync_cache.py`, `scan_market.py` | `wyckoff/data/dnse_ohlc.py` |
| `vnstock` 6 (nguồn DNSE, SSI) | Dự phòng khi DNSE lỗi và máy có cài; nguồn của `Config()`, `backtest.py` | `wyckoff/data/fetcher.py` |

- Khóa: `WYCKOFF_DNSE_MD_API_KEY`, `WYCKOFF_DNSE_MD_API_SECRET` trong `.env`, dùng chung với nến realtime.
- Cổ phiếu gửi `type=STOCK`, chỉ số (VNINDEX) gửi `type=INDEX`. Mỗi yêu cầu ký HMAC (`wyckoff/dnse.py::sign`).
- DNSE trả `{t, o, h, l, c, v}`: `t` là 00:00 giờ Việt Nam tính bằng giây Unix, giá đã điều chỉnh, khối lượng tính bằng
  cổ phiếu (số đo ở [data-source.md](data-source.md#nguồn-dnse-trực-tiếp)).
- `price_source(cfg)` thử DNSE trước. DNSE có dữ liệu thì dùng luôn; lỗi (mạng, khóa) mới thử `vnstock`.

## 2. Cache trên máy cá nhân

`get_ohlcv` (`wyckoff/data/loader.py`) là điểm vào duy nhất để lấy nến ngày:

```mermaid
flowchart TD
    A["get_ohlcv(mã, start, end)"] --> B{"Server offline?<br/>WYCKOFF_OFFLINE=1"}
    B -- "có" --> R["Chỉ đọc cache/&lt;MÃ&gt;_1D.csv"]
    B -- "không" --> C{"Cache phủ từ start?"}
    C -- "không" --> F["Tải trọn lịch sử"]
    C -- "có, đã tới end" --> K["Dùng cache"]
    C -- "có, còn thiếu" --> I["Tải từ (ngày cuối − 10 ngày)"]
    I --> O{"Vùng chồng lấn khớp?<br/>lệch close ≤ 0,1%"}
    O -- "khớp" --> M["Nối phần mới vào cache"]
    O -- "lệch: sự kiện quyền" --> F
    F --> D["Bỏ nến hôm nay nếu trước 15:00"]
    M --> D
    K --> D
    D --> S["Ghi cache/&lt;MÃ&gt;_1D.csv"]
    I -. "nguồn lỗi, stale_ok" .-> X["Trả cache đang có, ghi log"]
    F -. "nguồn lỗi, stale_ok" .-> X
```

- **Không look-ahead:** trước 15:00 giờ Việt Nam, nến hôm nay chưa hoàn tất nên bị bỏ (`drop_incomplete_today`).
- **`stale_ok`:** trang cổ phiếu và CLI phân tích bật cờ này. Nguồn lỗi thì phân tích trên cache sẵn có thay vì báo
  502; chưa có cache thì vẫn báo lỗi (#107). Script đồng bộ không bật cờ này, để biết khi nguồn lỗi.
- **Kiểm tra sau khi tải:** `validate_ohlcv` (nến hỏng, khối lượng 0) và `check_adjustment` (phiên biến động vượt biên
  độ, dấu hiệu giá chưa điều chỉnh) chỉ ghi log, không chặn.

## 3. Đưa lên server

VM Azure không có khóa nguồn dữ liệu, chạy `WYCKOFF_OFFLINE=1` và chỉ đọc CSV do máy cá nhân gửi lên.

```mermaid
sequenceDiagram
    autonumber
    participant PC as Máy cá nhân
    participant DNSE
    participant VM as VM Azure
    Note over PC: 15:15 scan_market.py<br/>(Task Scheduler)
    PC->>DNSE: GET /price/ohlc từng mã (tải phần mới)
    DNSE-->>PC: nến ngày
    PC->>PC: ghi cache/*.csv
    Note over PC: khoảng 15:30 sync_cache.py --host
    PC->>VM: scp cache/*.csv
    Note over VM: 16:15 wyckoff-scan.timer<br/>16:25 wyckoff-alerts.timer
    VM->>VM: quét, cảnh báo trên CSV mới
```

Lịch chạy: [screener.md](screener.md#chạy-tự-động), [deploy.md](deploy.md#đồng-bộ-hằng-ngày).

## 4. Phân tích và view model

Khi trình duyệt mở `/co-phieu/HPG`, API làm các bước sau trong `AnalysisStore.get(mã, khung)`
(`wyckoff/web/store.py`):

1. **Cache trong RAM.** Có kết quả của (mã, khung) chưa quá `WYCKOFF_TTL_S` (mặc định 300 giây) thì trả ngay. Mỗi
   khóa có khóa riêng nên hai người mở cùng lúc chỉ phân tích một lần. `refresh=true` (nút "Phân tích lại") bỏ qua
   cache này.
2. **`load_ohlcv`** (`wyckoff/service.py`): đọc nến ngày qua `get_ohlcv`, kèm khoảng 120 phiên khởi động chỉ báo. Khung
   `1W` gộp từ nến ngày (`resample_weekly`, nhãn là phiên cuối của tuần). Mã `DEMO` dùng dữ liệu tổng hợp.
3. **`run_analysis` → `analyze`** (`wyckoff/pipeline.py`): chỉ báo, swing, trading range, sự kiện (SC, Spring, SOS,
   rồi PS, AR, ST, LPS, UTAD...), vòng đời sự kiện, pha A–E, giai đoạn, đánh giá lại (`revision.py`). Thiếu nến
   (dưới SMA cộng cửa sổ swing) thì trả 422.
4. **Bối cảnh thị trường** (chỉ khung 1D): đọc VNINDEX bằng `load_index` theo cùng đường như cổ phiếu. Từ đó có nhận
   định thị trường và chuỗi RS (`relative_strength`) cho quy tắc RS yếu.
5. **`build_view`** (`wyckoff/web/viewmodel.py`): đổi `AnalysisResult` thành JSON cho dashboard. Mọi con số do
   Python tính; giao diện chỉ vẽ.

Các trường của view model mà biểu đồ dùng:

| Trường | Nội dung | Vẽ thành |
|---|---|---|
| `bars[]` | `t, o, h, l, c, v`, `vr` (×TB20), `vma`, `ema_fast`, `ema_slow`, `rs`, `rs_sma` | Nến, cột khối lượng, đường TB20, EMA |
| `view_from` | Chỉ số nến đầu của khung nhìn mặc định (đủ thấy cấu trúc hiện tại) | Nút "Mặc định" |
| `ranges[]` | Trading range: hỗ trợ, kháng cự, nến đầu và cuối, `current` | Hộp vùng giao dịch, đường Kháng cự / Hỗ trợ |
| `phase_segments[]` | `phase` (A–E, invalid, potential), `i0`, `i1` | Dải nền pha |
| `stage_segments[]` | Giai đoạn (accumulation, markup...) theo đoạn nến | Dải giai đoạn |
| `chart_events[]` | Sự kiện Wyckoff, nến `i`, trạng thái (tiềm năng, xác nhận, bác bỏ) | Nhãn sự kiện, cột khối lượng SC đỏ, SOS xanh |
| `ema_crosses[]` | Nến EMA cắt nhau, hướng | Chấm trên đường EMA |

Đặc tả đủ của view model và API ở [handoff-dashboard.md](handoff-dashboard.md#api).

## 5. Từ API tới biểu đồ

```mermaid
sequenceDiagram
    autonumber
    actor U as Người dùng
    participant B as Trình duyệt
    participant N as Next.js server<br/>app/co-phieu/[symbol]/page.tsx
    participant F as FastAPI
    U->>B: mở /co-phieu/HPG
    B->>N: GET /co-phieu/HPG (cookie phiên)
    N->>F: getAnalysis("HPG", "1D")<br/>GET /api/analysis/HPG?tf=1D
    F-->>N: view model JSON (hoặc 404 / 422 / 502)
    N-->>B: HTML + dữ liệu cho Dashboard
    B->>B: ProChart dựng lightweight-charts
    Note over B: setData(bars), EMA, khối lượng,<br/>dải pha, hộp range, nhãn sự kiện
    U->>B: zoom, kéo, rê chuột
    B->>B: Readout đọc bars[i], không gọi API
```

- **Trang server** (`page.tsx`) chuẩn hóa mã và khung (`?tf=1W`), gọi `getAnalysis` trong `lib/api.ts` để cookie phiên
  được chuyển tiếp. Lỗi API thì hiện `ErrorPanel` với thông báo của server.
- **Trình duyệt gọi `/api/*`** (ví dụ diễn giải, hỏi Agent, realtime): `next.config.ts` rewrite sang FastAPI, không
  gọi thẳng cổng 8000.
- **`ProChart`** (`web/components/wyckoff-pro/ProChart.tsx`):
  - Dựng một lần hai pane giá và khối lượng (`chartEngine.ts`), đổi mã hay giao diện Sáng/Tối chỉ cập nhật.
  - Lớp vẽ riêng nằm trong `chartLayers.ts`: dải pha, vùng giá, nhãn sự kiện, vùng xác nhận và bác bỏ, nét vẽ
    của người dùng (chỉ ở `localStorage`), vạch tô sáng, vùng dự đoán minh họa.
  - Mọi số hiển thị đi qua `lib/format.ts`.

## 6. Nhánh nến realtime (#70)

Nến hôm nay đang hình thành chỉ dành cho admin, chỉ để xem: không vào cache, không vào phân tích, không vào view model.

```mermaid
sequenceDiagram
    autonumber
    participant B as ProChart<br/>lib/useRealtime.ts
    participant F as FastAPI<br/>/api/realtime/HPG
    participant H as RealtimeHub (RAM)
    participant D as DNSE
    B->>F: GET /api/realtime (một lần)
    F-->>B: {enabled, market_open}
    loop mỗi 3 giây, nút Trực tiếp bật, tab đang hiện
        B->>F: GET /api/realtime/HPG?tf=1D
        F->>H: touch(HPG) gia hạn 30 giây
        opt lần đầu trong ngày
            H->>D: REST secdef (giá tham chiếu) + nến 1 phút từ 09:00
        end
        H->>D: WebSocket subscribe ohlc.1D (một kết nối cho mọi tab)
        D-->>H: nến ngày mỗi khi có lệnh khớp
        F-->>B: {status, bar, updated, note}
        B->>B: candles.update(): thân rỗng màu --color-live
    end
```

- `status`:
  - `live`: có nến.
  - `waiting`: chưa có lệnh khớp.
  - `held`: nghi giá hôm nay đã điều chỉnh mà cache chưa đồng bộ, nên không vẽ.
  - `closed`: ngoài 09:00–15:05, hoặc cache đã có nến hôm nay.
- Khung 1W: server gộp nến hôm nay vào nến tuần hiện tại. Biểu đồ thay nến tuần cuối thay vì nối thêm.
- Bật cần đủ bốn điều kiện:
  - `WYCKOFF_REALTIME=1` trong `.env` rồi khởi động lại `serve.py`;
  - có khóa `WYCKOFF_DNSE_MD_*`;
  - đăng nhập tài khoản admin;
  - mở mã thật (không phải DEMO).

  Chi tiết: [broker-dnse.md](broker-dnse.md#nến-realtime-70).

## Khi biểu đồ không hiện

| Hiện tượng | Nguyên nhân thường gặp | Kiểm tra |
|---|---|---|
| 401 ở `/api/*` | Chưa đăng nhập hoặc phiên hết hạn | Đăng nhập lại |
| 404 "Mã ... chưa có trong dữ liệu đã đồng bộ" | Server offline, chưa có CSV của mã | `sync_cache.py --symbols <MÃ>` |
| 404 "Không tìm thấy mã" | Mã không có trên DNSE | `python scripts/check_dnse_data.py <MÃ>` |
| 422 "chỉ có N nến" | Mã mới niêm yết, chưa đủ nến cho chỉ báo | Chờ thêm phiên hoặc xem khung 1D |
| 502 | Nguồn lỗi và chưa có cache | Log `serve.py`; khóa `WYCKOFF_DNSE_MD_*` |
| Dữ liệu dừng ở phiên trước | Trước 15:00, hoặc nguồn lỗi nên dùng cache (log "dùng cache đến") | `check_dnse_data.py`, giờ hệ thống |
| Không có nút Trực tiếp | Thiếu `WYCKOFF_REALTIME=1`, không phải admin, mã DEMO | `GET /api/realtime` trả `enabled` |
| Có nút, không có nến hôm nay | Ngoài giờ, tab ẩn, hoặc `held` | Nhãn trạng thái cạnh tiêu đề biểu đồ |

## Tài liệu liên quan

- [data-source.md](data-source.md): nguồn dữ liệu, số đo DNSE, phương án lâu dài.
- [deploy.md](deploy.md): server offline, đồng bộ hằng ngày.
- [handoff-dashboard.md](handoff-dashboard.md): đặc tả giao diện và bảng API.
- [broker-dnse.md](broker-dnse.md#nến-realtime-70): nến realtime.
- [event-definitions.md](event-definitions.md), [stage-definitions.md](stage-definitions.md),
  [revision-rules.md](revision-rules.md): định nghĩa sự kiện, giai đoạn, đánh giá lại.
