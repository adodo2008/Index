/* ============================================================
   摸鱼の引导页 · 交互脚本
   1) 入场动画   2) 背景气泡   3) 访问计数
   ============================================================ */
(function () {
	'use strict';

	var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/* ---------------- 1. 入场动画 ---------------- */
	function reveal() {
		var bio = document.querySelector('.bio');
		if (bio) bio.classList.add('ready');
	}

	if (document.readyState === 'complete') {
		setTimeout(reveal, 60);
	} else {
		window.addEventListener('load', function () { setTimeout(reveal, 60); });
	}

	/* ---------------- 2. 背景气泡 ---------------- */
	var bg = document.querySelector('.bg');
	var COLORS = ['#81ecec', '#74b9ff', '#a29bfe', '#ffeaa7', '#fab1a0', '#ff7675', '#fd79a8'];
	var isSmallScreen = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
	var INTERVAL = isSmallScreen ? 900 : 520;   // 手机上放慢，少画点
	var MAX_CIRCLES = isSmallScreen ? 6 : 14;
	var spawnTimer = null;

	function randomColor() {
		return COLORS[Math.floor(Math.random() * COLORS.length)];
	}

	function spawnCircle() {
		if (!bg) return;
		var life = 4 + Math.random() * 6;             // 4 ~ 10 秒
		var circle = document.createElement('div');
		circle.className = 'circle';
		circle.style.left = (Math.random() * 96 + 2) + 'vw';
		circle.style.top = (Math.random() * 92 + 2) + 'vh';
		circle.style.backgroundColor = randomColor();
		circle.style.setProperty('--grow-time', life.toFixed(1) + 's');
		bg.appendChild(circle);
		setTimeout(function () {
			if (circle.parentNode) circle.parentNode.removeChild(circle);
		}, life * 1000);
		if (bg.childNodes.length > MAX_CIRCLES && bg.firstChild) {
			bg.removeChild(bg.firstChild);
		}
	}

	function loopCircles() {
		spawnCircle();
		spawnTimer = setTimeout(loopCircles, INTERVAL);
	}

	function startCircles() {
		if (reduceMotion || !bg || spawnTimer) return;
		spawnCircle();
		spawnTimer = setTimeout(loopCircles, INTERVAL);
	}

	function stopCircles() {
		if (spawnTimer) { clearTimeout(spawnTimer); spawnTimer = null; }
	}

	startCircles();

	// 切到后台就停掉动画，省电
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) {
			stopCircles();
		} else {
			startCircles();
		}
	});

	/* ---------------- 3. 访问计数 ---------------- */
	// 免费计数服务（无需注册、支持跨域）。想换服务只需改这里的地址与键名。
	var COUNTER = {
		api: 'https://abacus.jasoncameron.dev',
		ns: '990080xyz',
		totalKey: 'home',
		dayPrefix: 'd-'
	};

	var apiBase = COUNTER.api + '/';
	var scoped = COUNTER.ns + '/';

	function pad2(n) { return n < 10 ? '0' + n : '' + n; }

	function todayKey() {
		var d = new Date();
		return COUNTER.dayPrefix + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
	}

	function fmt(n) {
		return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	}

	function readStore(kind, key) {
		try { return window[kind].getItem(key); } catch (e) { return null; }
	}

	function writeStore(kind, key, value) {
		try { window[kind].setItem(key, value); } catch (e) { /* 隐私模式忽略 */ }
	}

	// action: 'hit' 自增并返回，'get' 只读；失败自动重试 1 次
	function callApi(action, key, cb, retry) {
		request(action, key, function (v) {
			if (v === null && !retry) {
				setTimeout(function () { callApi(action, key, cb, true); }, 900);
				return;
			}
			cb(v);
		});
	}

	function request(action, key, cb) {
		var finished = false;
		var ctrl = window.AbortController ? new AbortController() : null;
		var timer = setTimeout(function () {
			if (finished) return;
			finished = true;
			if (ctrl) ctrl.abort();
			cb(null);
		}, 6000);

		var opts = { cache: 'no-store' };
		if (ctrl) opts.signal = ctrl.signal;

		fetch(apiBase + action + '/' + scoped + key, opts)
			.then(function (res) { return res.json(); })
			.then(function (json) {
				if (finished) return;
				finished = true;
				clearTimeout(timer);
				var v = json && Number(json.value);
				cb(isFinite(v) && v >= 0 ? v : null);
			})
			.catch(function () {
				if (finished) return;
				finished = true;
				clearTimeout(timer);
				cb(null);
			});
	}

	function countUp(el, to) {
		if (reduceMotion) { el.textContent = fmt(to); return; }
		var from = Math.max(0, to - 8);
		var start = null;
		var duration = 700;
		function step(ts) {
			if (start === null) start = ts;
			var p = Math.min(1, (ts - start) / duration);
			var eased = 1 - Math.pow(1 - p, 3);
			el.textContent = fmt(Math.round(from + (to - from) * eased));
			if (p < 1) {
				requestAnimationFrame(step);
			} else {
				el.textContent = fmt(to);
			}
		}
		requestAnimationFrame(step);
	}

	function initCounter() {
		var box = document.getElementById('stats');
		var pvEl = document.getElementById('pv');
		var todayEl = document.getElementById('today');
		if (!box || !pvEl || !todayEl) return;

		var day = todayKey();

		// 同一个会话里刷新不重复计数；同一天只计一次“今日”
		var needTotalHit = readStore('sessionStorage', 'pv-session') !== '1';
		var needDayHit = readStore('localStorage', 'pv-day') !== day;

		var pending = 2;
		var result = { total: null, today: null };

		function done() {
			if (--pending > 0) return;

			var total = result.total;
			var today = result.today;

			if (total === null) {
				var cached = parseInt(readStore('localStorage', 'pv-cache-total'), 10);
				if (!isNaN(cached)) total = cached;
			}
			if (today === null) {
				var cachedToday = parseInt(readStore('localStorage', 'pv-cache-today'), 10);
				if (!isNaN(cachedToday)) today = cachedToday;
			}

			if (total === null && today === null) return;   // 接口挂了也没有缓存：直接隐藏

			if (total !== null) {
				writeStore('localStorage', 'pv-cache-total', total);
				pvEl.textContent = fmt(total);
				box.hidden = false;
				countUp(pvEl, total);
			} else {
				pvEl.parentNode && (pvEl.parentNode.style.display = 'none');
			}

			if (today !== null) {
				writeStore('localStorage', 'pv-cache-today', today);
				todayEl.textContent = fmt(today);
				box.hidden = false;
				countUp(todayEl, today);
			} else {
				var sep = box.querySelector('.sep');
				if (sep) sep.style.display = 'none';
				if (todayEl.parentNode) todayEl.parentNode.style.display = 'none';
			}
		}

		callApi(needTotalHit ? 'hit' : 'get', COUNTER.totalKey, function (v) {
			result.total = v;
			if (v !== null && needTotalHit) writeStore('sessionStorage', 'pv-session', '1');
			done();
		});

		callApi(needDayHit ? 'hit' : 'get', day, function (v) {
			result.today = v;
			if (v !== null && needDayHit) writeStore('localStorage', 'pv-day', day);
			done();
		});
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', initCounter);
	} else {
		initCounter();
	}
})();
