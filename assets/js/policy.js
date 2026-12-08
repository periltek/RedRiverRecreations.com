/*
 * The Red - policy pages.
 *
 * Terms of Use and the Privacy Policy are one JSON document (data/policies.json), so the
 * website and the app cannot drift apart. This file reads it and draws the page: a
 * sticky index, the sections, and a reading marker that follows the scroll.
 */
(function () {
	"use strict";

	var kind = document.body.getAttribute("data-policy");
	if (kind !== "terms" && kind !== "privacy") {
		return;
	}

	var doc = document.getElementById("policy-doc");
	var index = document.getElementById("policy-index");
	var eyebrow = document.getElementById("policy-eyebrow");
	var title = document.getElementById("policy-title");
	var summary = document.getElementById("policy-summary");
	var meta = document.getElementById("policy-meta");

	var OTHER = {
		terms: { href: "privacy.html", label: "Privacy Policy" },
		privacy: { href: "terms.html", label: "Terms of Use" }
	};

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

	function fail(error) {
		if (index) {
			index.textContent = "";
		}
		doc.textContent = "";
		var box = element("div", "policy__error");
		box.appendChild(document.createTextNode(
			"The policy text could not be loaded here (" + (error && error.message ? error.message : "unknown error") + "). "));
		var raw = element("a", null, "Open the policy file directly");
		raw.href = "data/policies.json";
		box.appendChild(raw);
		box.appendChild(document.createTextNode(
			", or write to AppSupport@RedRiverRecreations.com and ask for a copy."));
		doc.appendChild(box);
	}

	function renderSection(section) {
		var wrap = element("section", "policy__section");
		var heading = element("h2", "policy__section-title", section.title);
		heading.id = section.id;

		var anchor = element("a", "policy__anchor", "#");
		anchor.href = "#" + section.id;
		anchor.setAttribute("aria-label", "Link to " + section.title);
		heading.appendChild(anchor);
		wrap.appendChild(heading);

		var body = section.body || [];
		for (var i = 0; i < body.length; i++) {
			wrap.appendChild(element("p", null, body[i]));
		}

		var bullets = section.bullets || [];
		if (bullets.length) {
			var list = element("ul");
			for (var j = 0; j < bullets.length; j++) {
				list.appendChild(element("li", null, bullets[j]));
			}
			wrap.appendChild(list);
		}

		return wrap;
	}

	function renderIndex(sections) {
		if (!index) {
			return [];
		}

		index.textContent = "";
		var links = [];
		for (var i = 0; i < sections.length; i++) {
			var link = element("a", null, sections[i].title);
			link.href = "#" + sections[i].id;
			link.setAttribute("data-section", sections[i].id);
			index.appendChild(link);
			links.push(link);
		}
		return links;
	}

	function trackReading(links) {
		if (!links.length || !("IntersectionObserver" in window)) {
			return;
		}

		var byId = {};
		for (var i = 0; i < links.length; i++) {
			byId[links[i].getAttribute("data-section")] = links[i];
		}

		var current = null;
		var observer = new IntersectionObserver(function (entries) {
			var visible = null;
			for (var i = 0; i < entries.length; i++) {
				if (entries[i].isIntersecting) {
					visible = entries[i].target.id;
					break;
				}
			}

			if (!visible || visible === current) {
				return;
			}

			current = visible;
			for (var j = 0; j < links.length; j++) {
				links[j].classList.toggle("is-active", links[j] === byId[visible]);
			}
		}, { rootMargin: "-30% 0px -60% 0px", threshold: 0 });

		var sections = document.querySelectorAll(".policy__section");
		for (var k = 0; k < sections.length; k++) {
			observer.observe(sections[k]);
		}
	}

	function render(book) {
		var page = book[kind];
		if (!page) {
			throw new Error("No " + kind + " section in data/policies.json");
		}

		document.title = page.title + " - The Red";
		if (eyebrow) {
			eyebrow.textContent = page.eyebrow || "";
		}
		if (title) {
			title.textContent = page.title;
		}
		if (summary) {
			summary.textContent = page.summary || "";
		}
		if (meta) {
			meta.textContent = "Effective " + (book.effective || "") +
				"  \u00B7  Version " + (book.version || "") +
				"  \u00B7  " + (book.publisher || "The Red");
		}

		var sections = page.sections || [];
		var links = renderIndex(sections);

		doc.textContent = "";
		if (page.intro) {
			doc.appendChild(element("p", "policy__intro", page.intro));
		}

		for (var i = 0; i < sections.length; i++) {
			doc.appendChild(renderSection(sections[i]));
		}

		var other = OTHER[kind];
		var next = element("div", "policy__next");
		var text = element("p", null, "Both documents apply whenever you use The Red.");
		next.appendChild(text);
		var link = element("a", "btn btn--line btn--small", "Read the " + other.label + " \u2192");
		link.href = other.href;
		next.appendChild(link);
		doc.appendChild(next);

		trackReading(links);
	}

	var active = document.querySelector('.policy__switch a[href="' + kind + '.html"]');
	if (active) {
		active.setAttribute("aria-current", "page");
	}

	if (!doc) {
		return;
	}

	if (window.fetch) {
		window.fetch("data/policies.json", { cache: "no-cache" })
			.then(function (response) {
				if (!response.ok) {
					throw new Error("HTTP " + response.status);
				}
				return response.json();
			})
			.then(render)
			.catch(fail);
	} else {
		fail(new Error("This browser cannot load the policy data"));
	}
})();
