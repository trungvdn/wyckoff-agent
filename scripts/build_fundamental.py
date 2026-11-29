import json
import urllib.request

headers = {
    "Accept": "application/json, text/plain, */*",
    "Origin": "https://dnse.com.vn",
    "Referer": "https://dnse.com.vn/",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
}

url = "https://entrade.com.vn"
req = urllib.request.Request(url, headers=headers)

with urllib.request.urlopen(req, timeout=15) as resp:
    raw = json.loads(resp.read().decode("utf-8"))

symbols = raw.get("symbols") or raw.get("data") or []
cache_data = {}

for item in symbols:
    if isinstance(item, str):
        ticker = item
        cache_data[ticker] = {
            "symbol": ticker,
            "name": ticker,
            "exchange": "HOSE",
            "industry": "",
            "eps": None,
            "market_cap": None
        }
    elif isinstance(item, dict):
        ticker = item.get("symbol") or item.get("ticker")
        if not ticker or len(ticker) != 3:
            continue
        cache_data[ticker] = {
            "symbol": ticker,
            "name": item.get("description") or item.get("companyName") or ticker,
            "exchange": (item.get("exchange") or "HOSE").upper(),
            "industry": item.get("industry") or item.get("sector") or "",
            "eps": item.get("eps"),
            "market_cap": item.get("marketCap")
        }

with open("fundamentals_cache.json", "w", encoding="utf-8") as f:
    json.dump(cache_data, f, ensure_ascii=False, indent=2)

print(f"Đã tạo khung fundamentals_cache.json với {len(cache_data)} mã từ DNSE")
