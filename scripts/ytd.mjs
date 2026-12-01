// Year to date, measured the way the label says: from the last close of the
// previous calendar year to the latest close.
//
// Until 22 Oct 2026 every "YTD" in the product — site, app, bot, the facts
// Ask AI phrases — was the change since the first bar of the stored year of
// history, i.e. a trailing one-year move. AAPL read +33.1% "YTD" when its move
// since 31 Dec 2025 was +26.5%. It surfaced on the app's AI screen, where the
// basket's mean "YTD" matched the index's one-year change to the hundredth.
//
// Bars are [t, o, h, l, c, v] with t in ms; a bar belongs to the UTC calendar
// year of its timestamp (sessions are stamped inside their trading day).
// Returns null when the history does not reach back past the year boundary —
// a listing that started this year has no year-to-date to state.
export function ytdChange(ohlc) {
  if (!ohlc?.length) return null;
  const last = ohlc.at(-1)[4];
  const year = new Date(ohlc.at(-1)[0]).getUTCFullYear();
  let base = null;
  for (const b of ohlc) {
    if (new Date(b[0]).getUTCFullYear() < year) {
      if (b[4] != null) base = b[4];
    } else break;
  }
  if (base == null || !base || last == null) return null;
  return +(((last - base) / base) * 100).toFixed(1);
}
