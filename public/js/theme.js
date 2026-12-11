// Theme preference: system (default) -> light -> dark. Loaded synchronously in <head>
// so the saved theme applies before first paint (no flash). External file: the CSP forbids inline scripts.
(function () {
	var KEY = 'theme';
	var MODES = ['system', 'light', 'dark'];
	var root = document.documentElement;

	function read() {
		try {
			var v = localStorage.getItem(KEY);
			return v === 'light' || v === 'dark' ? v : 'system';
		} catch (e) {
			return 'system';
		}
	}

	function apply(mode) {
		if (mode === 'system') root.removeAttribute('data-theme');
		else root.setAttribute('data-theme', mode);
	}

	apply(read());

	document.addEventListener('DOMContentLoaded', function () {
		var buttons = document.querySelectorAll('[data-theme-toggle]');
		function sync(mode) {
			var next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
			buttons.forEach(function (btn) {
				btn.setAttribute('data-mode', mode);
				btn.setAttribute('aria-label', 'Color theme: ' + mode + '. Switch to ' + next + '.');
				btn.title = 'Theme: ' + mode;
			});
		}
		sync(read());
		buttons.forEach(function (btn) {
			btn.addEventListener('click', function () {
				var mode = MODES[(MODES.indexOf(read()) + 1) % MODES.length];
				try {
					if (mode === 'system') localStorage.removeItem(KEY);
					else localStorage.setItem(KEY, mode);
				} catch (e) {
					/* storage blocked: theme applies for this page only */
				}
				apply(mode);
				sync(mode);
			});
		});
	});
})();
