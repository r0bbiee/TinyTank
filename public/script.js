/* =========================================================
   Tiny Tank | The Pygmy Hippo ($TINYTANK)
   ========================================================= */

(function () {
  "use strict";

  var CONTRACT = "AA3VLt3muGJiXedDaMnkcst3pfjrg1JBxgHVSdSbpump";
  var REFRESH_MS = 30000;

  /* ---------- copy the contract address ---------- */

  var resetTimer;

  var flash = function (button, message) {
    var label = button.querySelector("span");
    if (!label) return;

    if (!button.dataset.original) button.dataset.original = label.textContent;
    label.textContent = message;

    clearTimeout(resetTimer);
    resetTimer = setTimeout(function () {
      label.textContent = button.dataset.original;
    }, 1800);
  };

  document.querySelectorAll("[data-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      var source = document.querySelector(button.dataset.copy);
      var text = source ? source.textContent.trim() : CONTRACT;

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(
          function () { flash(button, "Copied"); },
          function () { flash(button, "Ctrl+C"); }
        );
        return;
      }

      // file:// and plain http fall back to a temporary selection
      var scratch = document.createElement("textarea");
      scratch.value = text;
      scratch.setAttribute("readonly", "");
      scratch.style.position = "fixed";
      scratch.style.opacity = "0";
      document.body.appendChild(scratch);
      scratch.select();

      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(scratch);
      flash(button, ok ? "Copied" : "Ctrl+C");
    });
  });

  /* ---------- live market data ---------- */

  var board = document.getElementById("stats");
  if (!board) return;

  var cell = function (name) { return board.querySelector('[data-stat="' + name + '"]'); };

  var money = function (value) {
    if (!isFinite(value)) return "--";
    if (value >= 1e9) return "$" + (value / 1e9).toFixed(2) + "B";
    if (value >= 1e6) return "$" + (value / 1e6).toFixed(2) + "M";
    if (value >= 1e3) return "$" + Math.round(value / 1e3) + "K";
    return "$" + value.toFixed(0);
  };

  var count = function (value) {
    if (!isFinite(value)) return "--";
    return value.toLocaleString("en-US");
  };

  // a fresh launch can run to four figures, where a decimal is just noise
  var percent = function (value) {
    var n = Number(value);
    if (!isFinite(n)) return "--";
    var digits = Math.abs(n) >= 100 ? 0 : 1;
    return (n > 0 ? "+" : "") + n.toFixed(digits) + "%";
  };

  var paint = function (pair) {
    var mcap = pair.marketCap || pair.fdv;
    var volume = pair.volume && pair.volume.h24;
    var liquidity = pair.liquidity && pair.liquidity.usd;
    var change = pair.priceChange && pair.priceChange.h24;
    var txns = (pair.txns && pair.txns.h24) || {};
    var buys = Number(txns.buys) || 0;
    var sells = Number(txns.sells) || 0;

    cell("mcap").textContent = money(Number(mcap));
    cell("vol").textContent = money(Number(volume));
    cell("liq").textContent = money(Number(liquidity));

    var changeCell = cell("change");
    changeCell.textContent = percent(change);
    if (change !== undefined && change !== null) {
      changeCell.dataset.dir = Number(change) >= 0 ? "up" : "down";
    }

    cell("buys").textContent = count(buys);
    cell("sells").textContent = count(sells);

    // an even split is the honest default when nothing has traded yet
    var total = buys + sells;
    cell("buyshare").style.width = (total ? (buys / total) * 100 : 50).toFixed(1) + "%";

    cell("status").textContent = "Live from Dexscreener on " + (pair.dexId || "solana");
    board.dataset.state = "live";
  };

  var load = function () {
    fetch("https://api.dexscreener.com/latest/dex/tokens/" + CONTRACT)
      .then(function (response) {
        if (!response.ok) throw new Error("Dexscreener responded " + response.status);
        return response.json();
      })
      .then(function (data) {
        var pairs = (data && data.pairs) || [];
        if (!pairs.length) throw new Error("no pair indexed yet");

        // the deepest pool is the one worth quoting
        paint(pairs.reduce(function (best, next) {
          var bestLiquidity = (best.liquidity && best.liquidity.usd) || 0;
          var nextLiquidity = (next.liquidity && next.liquidity.usd) || 0;
          return nextLiquidity > bestLiquidity ? next : best;
        }));
      })
      .catch(function () {
        // never invent a number: leave the dashes and say why
        if (board.dataset.state !== "live") {
          cell("status").textContent = "Waiting for the first trades";
          board.dataset.state = "waiting";
        }
      });
  };

  load();

  var timer = setInterval(load, REFRESH_MS);

  // stop polling while the tab is in the background
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      clearInterval(timer);
    } else {
      load();
      timer = setInterval(load, REFRESH_MS);
    }
  });
})();
