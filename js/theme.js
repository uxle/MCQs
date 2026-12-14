(function () {
    const ORDER = ["light", "warm", "dark"];
    const LABELS = {
        light: "Switch to warm eye-care mode",
        warm: "Switch to dark mode",
        dark: "Switch to light mode"
    };
    const ICONS = {
        light: "eye",
        warm: "moon",
        dark: "sun"
    };

    function currentTheme() {
        const t = document.documentElement.dataset.theme;
        return ORDER.includes(t) ? t : "light";
    }

    function nextTheme(theme) {
        return ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    }

    function applyThemeUI(toggleBtn, theme, animate) {
        toggleBtn.innerHTML = window.MCQ.icon(ICONS[theme]);
        toggleBtn.setAttribute("aria-label", LABELS[theme]);
        toggleBtn.title = LABELS[theme];

        if (animate) {
            toggleBtn.classList.remove("spin");
            void toggleBtn.offsetWidth;
            toggleBtn.classList.add("spin");
        }

        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            const bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
            if (bg) meta.setAttribute("content", bg);
        }
    }

    function initTheme(toggleBtn) {
        applyThemeUI(toggleBtn, currentTheme(), false);

        toggleBtn.addEventListener("click", () => {
            const next = nextTheme(currentTheme());
            document.documentElement.dataset.theme = next;

            try {
                localStorage.setItem("mcq-theme", next);
            } catch (e) {
                /* localStorage unavailable — theme still applies for this session */
            }

            applyThemeUI(toggleBtn, next, true);
            window.dispatchEvent(new Event("mcq:theme"));
        });
    }

    window.MCQ = window.MCQ || {};
    window.MCQ.initTheme = initTheme;
})();
