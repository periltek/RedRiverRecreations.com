/*
 * Public testing notice for the Red Web mirror.
 *
 * Every page links this one file, so the notice is written once and cannot drift
 * between pages. It opens a gate that visitors must acknowledge before reading,
 * then leaves a standing banner so the testing state stays visible. The
 * acknowledgement is remembered per browser and re-asked when NOTICE_VERSION
 * changes.
 */
(function () {
	"use strict";

	var STORAGE_KEY = "red.publicTestNotice";
	var NOTICE_VERSION = 1;

	var COPY = {
		eyebrow: "Public testing mode",
		title: "You are viewing a public test of The Red",
		intro: "The Red is live on the web in public testing. Final construction is not finished yet.",
		points: [
			"Information may be in a testing state, incomplete, out of date, or incorrect.",
			"Listings, hours, offers and announcements are published by their owners and may still change."
		],
		advice: "Please confirm anything important directly with the business or the relevant agency before you rely on it.",
		thanks: "Patience for updates and final construction completes is greatly appreciated.",
		ack: "I understand this is a public test and that the information here may be incorrect.",
		agree: "I understand and agree",
		privacy: "Privacy & security policy",
		banner: "Public testing mode — some information may be incomplete or inaccurate while construction finishes.",
		review: "Read the notice"
	};

	function readState() {
		try {
			var raw = window.localStorage.getItem(STORAGE_KEY);
			if (!raw) {
				return 0;
			}
			var parsed = JSON.parse(raw);
			return parsed && parsed.version === NOTICE_VERSION ? NOTICE_VERSION : 0;
		} catch (error) {
			return 0;
		}
	}

	function writeState() {
		try {
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
				version: NOTICE_VERSION,
				acceptedUtc: new Date().toISOString()
			}));
		} catch (error) {
			/* Storage can be unavailable (private mode, file://). The gate simply
			   asks again on the next page, which is the safe failure. */
		}
	}

	function element(tag, className, text) {
		var node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		if (text) {
			node.appendChild(document.createTextNode(text));
		}
		return node;
	}

	function buildGate() {
		var gate = element("div", "red-test-gate");
		gate.id = "red-test-gate";
		gate.setAttribute("role", "dialog");
		gate.setAttribute("aria-modal", "true");
		gate.setAttribute("aria-labelledby", "red-test-title");

		var card = element("div", "red-test-card");
		card.appendChild(element("p", "red-test-eyebrow", COPY.eyebrow));

		var title = element("h2", "red-test-title", COPY.title);
		title.id = "red-test-title";
		card.appendChild(title);

		card.appendChild(element("p", "red-test-intro", COPY.intro));

		var list = element("ul", "red-test-points");
		for (var i = 0; i < COPY.points.length; i++) {
			list.appendChild(element("li", null, COPY.points[i]));
		}
		card.appendChild(list);

		card.appendChild(element("p", "red-test-advice", COPY.advice));
		card.appendChild(element("p", "red-test-thanks", COPY.thanks));

		var ack = element("label", "red-test-ack");
		var check = document.createElement("input");
		check.type = "checkbox";
		check.id = "red-test-check";
		ack.appendChild(check);
		ack.appendChild(element("span", null, COPY.ack));
		card.appendChild(ack);

		var actions = element("div", "red-test-actions");
		var agree = element("button", "red-test-agree", COPY.agree);
		agree.type = "button";
		agree.disabled = true;
		actions.appendChild(agree);

		var privacy = element("a", "red-test-privacy", COPY.privacy);
		privacy.href = "privacy.html";
		actions.appendChild(privacy);
		card.appendChild(actions);

		gate.appendChild(card);

		check.addEventListener("change", function () {
			agree.disabled = !check.checked;
		});

		agree.addEventListener("click", function () {
			writeState();
			closeGate();
		});

		return { gate: gate, check: check };
	}

	var currentGate = null;

	function openGate() {
		if (currentGate) {
			return;
		}

		var built = buildGate();
		currentGate = built;
		document.body.appendChild(built.gate);
		document.documentElement.className += " red-test-locked";
		window.setTimeout(function () {
			try {
				built.check.focus();
			} catch (error) {
				/* Focusing is a courtesy; some embedded viewers refuse it. */
			}
		}, 30);
	}

	function closeGate() {
		if (!currentGate) {
			return;
		}

		if (currentGate.gate.parentNode) {
			currentGate.gate.parentNode.removeChild(currentGate.gate);
		}
		document.documentElement.className =
			document.documentElement.className.replace(/\bred-test-locked\b/g, "").replace(/\s+/g, " ").replace(/^\s|\s$/g, "");
		currentGate = null;
		showBanner();
	}

	var banner = null;

	function showBanner() {
		if (banner) {
			return;
		}

		banner = element("div", "red-test-banner");
		banner.setAttribute("role", "status");
		banner.appendChild(element("span", "red-test-banner-text", COPY.banner));

		var review = element("button", "red-test-banner-button", COPY.review);
		review.type = "button";
		review.addEventListener("click", function () {
			if (banner && banner.parentNode) {
				banner.parentNode.removeChild(banner);
			}
			banner = null;
			openGate();
		});
		banner.appendChild(review);

		document.body.appendChild(banner);
	}

	function start() {
		if (readState() === NOTICE_VERSION) {
			showBanner();
			return;
		}

		openGate();
	}

	if (document.readyState === "loading") {
		document.addEventListener("DOMContentLoaded", start);
	} else {
		start();
	}
})();
