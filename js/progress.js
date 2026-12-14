(function () {
    const MAX_SEGMENTS = 24;

    // Segmented progress: each question is a clickable segment that fills green / red / grey
    // as it is answered, so the bar doubles as a live scorecard and question navigator.
    // Very long quizzes fall back to a single continuous bar.
    function renderProgress(trackEl, labelEl, total, currentIdx, responses, onJump) {
        const current = total > 0 ? currentIdx + 1 : 0;
        labelEl.innerHTML = `<b>${current}</b> / ${total}` + (total > 1 && current === total ? " · last one" : "") + (total > 1 ? ` <span class="progress-caret" aria-hidden="true">▾</span>` : "");
        labelEl.disabled = total <= 1;
        trackEl.setAttribute("aria-valuetext", `Question ${current} of ${total}`);
        trackEl.setAttribute("aria-valuenow", String(current));
        trackEl.setAttribute("aria-valuemax", String(total));

        if (total > MAX_SEGMENTS) {
            let bar = trackEl.querySelector(".seg-bar > i");
            if (!bar) {
                trackEl.replaceChildren();
                const wrap = document.createElement("span");
                wrap.className = "seg-bar";
                bar = document.createElement("i");
                wrap.appendChild(bar);
                trackEl.appendChild(wrap);
            }
            const done = responses ? responses.filter(Boolean).length : currentIdx;
            requestAnimationFrame(() => { bar.style.width = `${(done / total) * 100}%`; });
            return;
        }

        if (trackEl.children.length !== total || !trackEl.querySelector(".seg")) {
            trackEl.replaceChildren();
            for (let i = 0; i < total; i++) {
                const seg = document.createElement("button");
                seg.type = "button";
                seg.className = "seg";
                seg.dataset.index = String(i);
                seg.addEventListener("click", () => {
                    if (typeof onJump === "function") onJump(i);
                });
                trackEl.appendChild(seg);
            }
        }

        Array.from(trackEl.children).forEach((seg, i) => {
            const r = responses && responses[i];
            let cls = "seg";
            let status = "unanswered";
            if (r) {
                if (r.skipped) {
                    cls += " done-skip";
                    status = "skipped";
                } else if (r.isCorrect) {
                    cls += " done-correct";
                    status = "correct";
                } else {
                    cls += " done-wrong";
                    status = "incorrect";
                }
            }
            if (i === currentIdx) cls += " current";
            if (seg.className !== cls) seg.className = cls;

            const label = `Question ${i + 1} (${status})`;
            if (seg.getAttribute("aria-label") !== label) {
                seg.setAttribute("aria-label", label);
                seg.title = label;
            }
            seg.setAttribute("aria-current", i === currentIdx ? "step" : "false");
        });
    }

    window.MCQ = window.MCQ || {};
    window.MCQ.renderProgress = renderProgress;
})();
