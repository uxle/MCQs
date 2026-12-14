(function () {
    const APP_NAME = "MCQ Practice";
    const SESSION_KEY = "mcq-active-session";
    const KEYS = "ABCDEF";
    const reduceMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

    class MCQEngine {
        constructor(containerId) {
            this.container = document.getElementById(containerId);
            this.state = new window.MCQ.QuizState();
            this.fullQuiz = null;      // the complete question set (so "practise missed" can return to it)
            this.busy = false;         // guards double-taps during a transition
            this.pendingIdx = null;    // selected option awaiting confirmation
            this.quizEls = null;
            this.screen = "home";
            this.init();
        }

        init() {
            this.renderShell();
            this.homeBtn.addEventListener("click", () => this.onHome());
            this.errorDismiss.addEventListener("click", () => this.hideError());
            window.MCQ.initTheme(this.themeToggle);

            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "hidden") this.saveSession();
            });
            window.addEventListener("pagehide", () => this.saveSession());

            if (!this.restoreSession()) {
                // Initial load shouldn't steal focus — it isn't a response to a user action.
                this.showHome({ focus: false });
            }
            document.addEventListener("keydown", (e) => this.onKey(e));
        }

        renderShell() {
            const I = window.MCQ.icon;
            this.container.innerHTML = `
                <div class="quiz-card">
                    <div class="quiz-topline">
                        <div class="brand">
                            ${window.MCQ.logo()}
                            <p class="quiz-eyebrow" id="quiz-eyebrow">${APP_NAME}</p>
                        </div>
                        <div class="topline-actions">
                            <button type="button" class="icon-btn" id="home-btn" aria-label="Home" title="Home">${I("home")}</button>
                            <button type="button" class="icon-btn" id="theme-toggle" aria-label="Switch to dark mode">${I("moon")}</button>
                        </div>
                    </div>

                    <div class="error-banner" id="error-banner" role="alert" hidden>
                        <span id="error-text"></span>
                        <button type="button" class="error-dismiss" id="error-dismiss" aria-label="Dismiss error">${I("x")}</button>
                    </div>

                    <p class="sr-only" id="sr-status" role="status" aria-live="polite"></p>

                    <div id="screen-root"></div>
                </div>
            `;

            this.homeBtn = this.container.querySelector("#home-btn");
            this.quizEyebrow = this.container.querySelector("#quiz-eyebrow");
            this.themeToggle = this.container.querySelector("#theme-toggle");
            this.errorBanner = this.container.querySelector("#error-banner");
            this.errorText = this.container.querySelector("#error-text");
            this.errorDismiss = this.container.querySelector("#error-dismiss");
            this.srStatus = this.container.querySelector("#sr-status");
            this.screenRoot = this.container.querySelector("#screen-root");
        }

        /* ---------------- helpers ---------------- */

        showError(message) {
            this.errorText.textContent = message;
            this.errorBanner.hidden = false;
            // Re-trigger the entrance and make sure it is actually seen, wherever the person has scrolled
            this.errorBanner.style.animation = "none";
            void this.errorBanner.offsetWidth;
            this.errorBanner.style.animation = "";
            this.errorBanner.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
        }

        hideError() { this.errorBanner.hidden = true; }

        saveSession() {
            if (this.screen !== "quiz" && this.screen !== "results" && this.screen !== "review") return;
            if (!this.state.questions || this.state.questions.length === 0) return;
            try {
                const payload = {
                    screen: this.screen,
                    fullQuiz: this.fullQuiz,
                    quiz: { title: this.state.title, questions: this.state.questions },
                    currentIdx: this.state.currentIdx,
                    responses: this.state.responses,
                    pendingIdx: this.pendingIdx,
                    savedAt: Date.now()
                };
                localStorage.setItem(SESSION_KEY, JSON.stringify(payload));
            } catch (e) {}
        }

        clearSession() {
            try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        }

        restoreSession() {
            try {
                const raw = localStorage.getItem(SESSION_KEY);
                if (!raw) return false;
                const data = JSON.parse(raw);
                if (!data || !data.quiz || !Array.isArray(data.quiz.questions) || data.quiz.questions.length === 0) {
                    this.clearSession();
                    return false;
                }
                const total = data.quiz.questions.length;
                const idx = Math.max(0, Math.min(Number(data.currentIdx) || 0, total - 1));
                this.fullQuiz = data.fullQuiz || data.quiz;
                this.state.title = data.quiz.title || "Assessment";
                this.state.questions = data.quiz.questions;
                this.state.reset();
                if (Array.isArray(data.responses)) {
                    for (let i = 0; i < total; i++) {
                        if (data.responses[i]) this.state.responses[i] = data.responses[i];
                    }
                    this.state.recomputeCounts();
                }
                this.state.currentIdx = idx;
                this.busy = false;
                this.hideError();
                this.homeBtn.hidden = false;

                if (data.screen === "results") {
                    this.showResultsScreen();
                } else if (data.screen === "review") {
                    this.showReviewScreen();
                } else {
                    this.screen = "quiz";
                    this.setEyebrow(this.state.title);
                    document.title = `${this.state.title} · ${APP_NAME}`;
                    this.quizEls = window.MCQ.renderQuizView(this.screenRoot);
                    this.screenRoot.classList.remove("screen-enter", "q-leave");
                    this.displayCurrentQuestion({ restorePendingIdx: typeof data.pendingIdx === "number" ? data.pendingIdx : null });
                }
                return true;
            } catch (e) {
                this.clearSession();
                return false;
            }
        }

        setEyebrow(text) {
            this.quizEyebrow.textContent = text;
            this.quizEyebrow.title = text;
        }

        /* Re-trigger the scene-entrance animation on the screen container */
        enter(cls = "screen-enter") {
            const el = this.screenRoot;
            el.classList.remove("screen-enter", "q-enter", "q-leave");
            void el.offsetWidth;
            el.classList.add(cls);
        }

        /* A new screen or question always starts at the top, never mid-scroll */
        resetScroll() {
            if (window.scrollY > 0) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
        }

        inProgress() {
            return !!this.screenRoot.querySelector(".screen-quiz") &&
                this.state.completedCount > 0 &&
                this.state.completedCount < this.state.questions.length;
        }

        confirmLeave() {
            return new Promise((resolve) => {
                if (typeof HTMLDialogElement === "undefined") { resolve(window.confirm("Leave this quiz? Your progress will be lost.")); return; }
                const d = document.createElement("dialog");
                d.className = "dialog";
                d.setAttribute("aria-labelledby", "leave-title");
                d.innerHTML = `
                    <h2 id="leave-title">Leave this quiz?</h2>
                    <p>You've answered ${this.state.completedCount} of ${this.state.questions.length}. Your progress will be lost.</p>
                    <div class="dialog-actions">
                        <button type="button" class="action-btn" data-r="leave">Leave</button>
                        <button type="button" class="btn-primary" data-r="stay" autofocus>Keep going</button>
                    </div>`;
                d.addEventListener("click", (e) => {
                    const r = e.target.closest("[data-r]");
                    if (r) d.close(r.dataset.r);
                    else if (e.target === d) d.close("stay");
                });
                d.addEventListener("close", () => { const out = d.returnValue === "leave"; d.remove(); resolve(out); });
                document.body.appendChild(d);
                d.showModal();
            });
        }

        async onHome() {
            if (this.busy) return;
            if (this.inProgress() && !(await this.confirmLeave())) return;
            this.showHome();
        }

        /* Keyboard: 1-6 / A-F selects an option, Enter or Space checks / continues */
        onKey(e) {
            if (!this.quizEls || !this.screenRoot.contains(this.quizEls.questionText)) return;
            if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
            const tag = (e.target.tagName || "").toLowerCase();
            if (tag === "input" || tag === "textarea" || e.target.isContentEditable) return;

            if (!this.state.answered) {
                if ((e.key === "Enter" || e.key === " ") && tag !== "button" && this.pendingIdx !== null) {
                    e.preventDefault();
                    this.submitSelection();
                    return;
                }
                const k = e.key.toLowerCase();
                if (k.length !== 1) return;
                const idx = /^[1-6]$/.test(k) ? Number(k) - 1 : "abcdef".indexOf(k);
                const opt = idx >= 0 ? this.quizEls.optionsStack.querySelectorAll(".option-item")[idx] : null;
                if (opt) { e.preventDefault(); opt.click(); }
            } else if ((e.key === "Enter" || e.key === " ") && tag !== "button") {
                e.preventDefault();
                this.quizEls.nextBtn.click();
            }
        }

        setNext(mode, label) {
            const btn = this.quizEls.nextBtn;
            btn.dataset.mode = mode;
            btn.innerHTML = mode === "advance" ? `${label} ${window.MCQ.icon("arrow", "icon-arrow")}` : label;
        }

        updateSkippedPill() {
            const pill = this.quizEls.skippedPill;
            const n = this.state.skippedCount;
            if (n > 0) {
                pill.querySelector(".chip-skip-pill").textContent = `${n} skipped`;
                pill.title = "Jump to a skipped question";
                pill.setAttribute("aria-label", `${n} skipped question${n === 1 ? "" : "s"}. Jump to next skipped question.`);
                pill.hidden = false;
            } else {
                pill.hidden = true;
            }
        }

        /* ---------------- Screens ---------------- */

        showHome({ focus = true } = {}) {
            this.screen = "home";
            this.clearSession();
            this.hideError();
            this.quizEls = null;
            this.pendingIdx = null;
            this.setEyebrow(APP_NAME);
            document.title = APP_NAME;
            this.homeBtn.hidden = true;     // already home

            const els = window.MCQ.renderHome(this.screenRoot, {
                onUpload: (data) => this.loadQuiz(data),
                onUploadError: (message) => this.showError(message),
                onMakeQuestions: () => this.showBuilder(),
                onExampleQuestions: () => this.loadQuiz(window.MCQ.sampleQuizData)
            });

            this.enter();
            this.resetScroll();
            if (focus) els.heading.focus({ preventScroll: true });
        }

        showBuilder() {
            this.screen = "builder";
            this.clearSession();
            this.hideError();
            this.quizEls = null;
            this.pendingIdx = null;
            this.homeBtn.hidden = false;
            this.setEyebrow("New quiz");
            document.title = `New quiz · ${APP_NAME}`;

            const els = window.MCQ.renderBuilder(this.screenRoot, {
                onStartQuiz: (data) => this.loadQuiz(data),
                onError: (message) => this.showError(message)
            });

            this.enter();
            this.resetScroll();
            this.saveSession();
            els.heading.focus({ preventScroll: true });
        }

        loadQuiz(data, { practice = false } = {}) {
            this.screen = "quiz";
            if (!practice) this.fullQuiz = data;
            this.state.title = data.title || "Assessment";
            this.state.questions = data.questions;
            this.state.reset();
            this.busy = false;
            this.pendingIdx = null;
            this.hideError();
            this.homeBtn.hidden = false;
            this.setEyebrow(this.state.title);
            document.title = `${this.state.title} · ${APP_NAME}`;
            this.quizEls = window.MCQ.renderQuizView(this.screenRoot);
            this.screenRoot.classList.remove("screen-enter", "q-leave");
            this.resetScroll();
            this.displayCurrentQuestion();
        }

        submitSelection() {
            if (this.state.answered || this.busy || this.pendingIdx === null) return;
            const els = this.quizEls;
            const q = this.state.questions[this.state.currentIdx];
            const total = this.state.questions.length;
            const isLast = this.state.currentIdx === total - 1;
            const selectedIdx = this.pendingIdx;
            const correctIdx = q.correct;

            const isCorrect = this.state.recordAnswer(q, selectedIdx, correctIdx, this.state.currentIdx);
            window.MCQ.applyOptionStyles(els.optionsStack, selectedIdx, correctIdx);
            window.MCQ.showFeedback(els.rationaleCard, {
                verdict: isCorrect ? "correct" : "wrong",
                answerKey: KEYS[correctIdx],
                rationale: q.rationale
            });
            window.MCQ.renderProgress(
                els.progressTrack,
                els.progressLabel,
                total,
                this.state.currentIdx,
                this.state.responses,
                (idx) => this.goToQuestion(idx)
            );
            this.updateSkippedPill();
            this.setNext("advance", isLast ? "Finish" : "Continue");
            els.kbdHint.innerHTML = "<kbd>Enter</kbd> to continue";
            this.srStatus.textContent = isCorrect
                ? "Correct."
                : `Incorrect. The correct answer is ${KEYS[correctIdx]}: ${window.MCQ.zoltoPlainText(q.options[correctIdx])}`;

            this.saveSession();

            // Hand the thumb/keyboard the next step, and make sure the explanation
            // is visible above the sticky action bar.
            els.nextBtn.focus({ preventScroll: true });
            setTimeout(() => els.rationaleCard.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" }), 160);
        }

        displayCurrentQuestion({ restorePendingIdx = null } = {}) {
            const els = this.quizEls;
            const q = this.state.questions[this.state.currentIdx];
            const total = this.state.questions.length;
            const isLast = this.state.currentIdx === total - 1;
            const existing = this.state.responses[this.state.currentIdx];
            const alreadyAnswered = !!(existing && !existing.skipped);

            this.pendingIdx = null;
            this.state.answered = alreadyAnswered;

            window.MCQ.renderQuestion(els.questionText, q);
            els.questionText.classList.remove("q-long", "q-xlong");
            const lc = window.MCQ.lengthClass(q.question);
            if (lc) els.questionText.classList.add(lc);

            window.MCQ.renderProgress(
                els.progressTrack,
                els.progressLabel,
                total,
                this.state.currentIdx,
                this.state.responses,
                (idx) => this.goToQuestion(idx)
            );
            this.updateSkippedPill();

            els.categoryChip.textContent = q.category || "";
            els.categoryChip.hidden = !q.category;
            els.prevBtn.hidden = this.state.currentIdx === 0;
            this.enter("q-enter");
            this.srStatus.textContent = "";

            els.progressLabel.onclick = () => {
                if (!this.busy) this.openQuestionJump();
            };

            els.prevBtn.onclick = () => {
                if (this.busy || this.state.currentIdx === 0) return;
                this.goToQuestion(this.state.currentIdx - 1);
            };

            els.skippedPill.onclick = () => {
                if (this.busy) return;
                const nextSkip = this.state.nextSkippedIdx(this.state.currentIdx);
                if (nextSkip !== -1 && nextSkip !== this.state.currentIdx) {
                    this.goToQuestion(nextSkip);
                }
            };

            if (alreadyAnswered) {
                window.MCQ.renderOptions(els.optionsStack, q, () => {});
                els.optionsStack.classList.remove("stagger");
                window.MCQ.applyOptionStyles(els.optionsStack, existing.selectedIdx, existing.correctIdx);
                window.MCQ.showFeedback(els.rationaleCard, {
                    verdict: existing.isCorrect ? "correct" : "wrong",
                    answerKey: KEYS[existing.correctIdx],
                    rationale: q.rationale
                });
                this.setNext("advance", isLast ? "Finish" : "Continue");
                els.kbdHint.innerHTML = "<kbd>Enter</kbd> to continue";
            } else {
                window.MCQ.hideFeedback(els.rationaleCard);
                this.setNext("skip", "Skip");
                els.kbdHint.innerHTML = existing && existing.skipped
                    ? `Skipped · <kbd>1</kbd>–<kbd>${q.options.length}</kbd> to answer`
                    : `<kbd>1</kbd>–<kbd>${q.options.length}</kbd> to select`;

                window.MCQ.renderOptions(els.optionsStack, q, (selectedIdx) => {
                    if (this.state.answered || this.busy) return;
                    if (this.pendingIdx === selectedIdx) {
                        this.pendingIdx = null;
                        window.MCQ.setSelectedOption(els.optionsStack, null);
                        this.setNext("skip", "Skip");
                        els.kbdHint.innerHTML = existing && existing.skipped
                            ? `Skipped · <kbd>1</kbd>–<kbd>${q.options.length}</kbd> to answer`
                            : `<kbd>1</kbd>–<kbd>${q.options.length}</kbd> to select`;
                    } else {
                        this.pendingIdx = selectedIdx;
                        window.MCQ.setSelectedOption(els.optionsStack, selectedIdx);
                        this.setNext("check", "Check");
                        els.kbdHint.innerHTML = `<kbd>Enter</kbd> to check · <kbd>1</kbd>–<kbd>${q.options.length}</kbd> to change`;
                    }
                    this.saveSession();
                });

                if (restorePendingIdx !== null && restorePendingIdx >= 0 && restorePendingIdx < q.options.length) {
                    this.pendingIdx = restorePendingIdx;
                    window.MCQ.setSelectedOption(els.optionsStack, restorePendingIdx);
                    this.setNext("check", "Check");
                    els.kbdHint.innerHTML = `<kbd>Enter</kbd> to check · <kbd>1</kbd>–<kbd>${q.options.length}</kbd> to change`;
                }
            }

            els.nextBtn.onclick = () => {
                if (this.busy) return;
                const mode = els.nextBtn.dataset.mode;
                if (mode === "check") {
                    this.submitSelection();
                    return;
                }
                if (mode === "skip") this.state.recordSkip(q, this.state.currentIdx);
                this.advance();
            };

            this.saveSession();
            els.questionText.focus({ preventScroll: true });
        }

        openQuestionJump() {
            const total = this.state.questions.length;
            if (total <= 1 || typeof HTMLDialogElement === "undefined") return;
            const d = document.createElement("dialog");
            d.className = "dialog q-jump-dialog";
            d.setAttribute("aria-labelledby", "q-jump-title");

            const done = this.state.completedCount;
            const left = total - done;
            d.innerHTML = `
                <div class="q-jump-head">
                    <div>
                        <h2 id="q-jump-title">Questions</h2>
                        <p class="q-jump-sub">${done} of ${total} answered · ${this.state.skippedCount} skipped · ${left} left</p>
                    </div>
                    <button type="button" class="icon-btn" data-close aria-label="Close">${window.MCQ.icon("x")}</button>
                </div>
                <div class="q-jump-grid" role="list"></div>
            `;

            const grid = d.querySelector(".q-jump-grid");
            for (let i = 0; i < total; i++) {
                const r = this.state.responses[i];
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "q-jump-cell";
                let status = "unanswered";
                if (r) {
                    if (r.skipped) { btn.classList.add("is-skipped"); status = "skipped"; }
                    else if (r.isCorrect) { btn.classList.add("is-correct"); status = "correct"; }
                    else { btn.classList.add("is-wrong"); status = "incorrect"; }
                }
                if (i === this.state.currentIdx) btn.classList.add("is-current");
                btn.textContent = String(i + 1);
                btn.setAttribute("aria-label", `Question ${i + 1} (${status})`);
                btn.addEventListener("click", () => {
                    d.close(String(i));
                });
                grid.appendChild(btn);
            }

            d.addEventListener("click", (e) => {
                if (e.target.closest("[data-close]") || e.target === d) d.close("");
            });
            d.addEventListener("close", () => {
                const val = d.returnValue;
                d.remove();
                if (val !== "") this.goToQuestion(Number(val));
            });

            document.body.appendChild(d);
            d.showModal();
            const cur = grid.querySelector(".is-current");
            if (cur) cur.scrollIntoView({ block: "nearest" });
        }

        goToQuestion(targetIdx) {
            if (this.busy || targetIdx === this.state.currentIdx) return;
            if (targetIdx < 0 || targetIdx >= this.state.questions.length) return;
            this.busy = true;
            const go = () => {
                this.busy = false;
                this.resetScroll();
                this.state.currentIdx = targetIdx;
                this.displayCurrentQuestion();
            };
            if (reduceMotion()) { go(); return; }
            this.screenRoot.classList.remove("screen-enter", "q-enter");
            this.screenRoot.classList.add("q-leave");
            setTimeout(go, 150);
        }

        advance() {
            if (this.busy) return;
            this.busy = true;
            const go = () => {
                this.busy = false;
                this.resetScroll();
                if (this.state.currentIdx < this.state.questions.length - 1) {
                    this.state.currentIdx++;
                    this.displayCurrentQuestion();
                } else {
                    this.state.finalizeUnanswered();
                    this.showResultsScreen();
                }
            };
            if (reduceMotion()) { go(); return; }
            // Exit (150ms, ease-in) before the next scene enters (ease-out)
            this.screenRoot.classList.remove("screen-enter", "q-enter");
            this.screenRoot.classList.add("q-leave");
            setTimeout(go, 150);
        }

        practiseMissed() {
            const missed = this.state.questions.filter((q, i) => this.state.responses[i] && !this.state.responses[i].isCorrect);
            if (missed.length === 0) return;
            const base = (this.fullQuiz && this.fullQuiz.title) || this.state.title;
            this.loadQuiz({ title: `${base} · practice`, questions: missed }, { practice: true });
        }

        showResultsScreen() {
            this.screen = "results";
            this.hideError();
            this.quizEls = null;
            this.pendingIdx = null;
            this.setEyebrow(`${this.state.title} · results`);
            document.title = `Results · ${this.state.title}`;

            const els = window.MCQ.renderResultsView(this.screenRoot);
            const missed = window.MCQ.renderResults(this.screenRoot, this.state);

            els.restartBtn.addEventListener("click", () => {
                if (missed > 0) this.practiseMissed();
                else this.loadQuiz({ title: this.state.title, questions: this.state.questions }, { practice: this.fullQuiz && this.state.questions !== this.fullQuiz.questions });
            });
            els.retakeBtn.addEventListener("click", () => {
                const full = this.fullQuiz || { title: this.state.title, questions: this.state.questions };
                this.loadQuiz(full);
            });
            els.exportBtn.addEventListener("click", () => window.MCQ.downloadResults(this.state));
            els.reviewBtn.addEventListener("click", () => this.showReviewScreen());

            this.enter();
            this.resetScroll();
            this.saveSession();
            els.resultsTitle.focus({ preventScroll: true });
        }

        showReviewScreen() {
            this.screen = "review";
            this.hideError();
            this.setEyebrow(`${this.state.title} · review`);
            document.title = `Review · ${this.state.title}`;

            const els = window.MCQ.renderReview(this.screenRoot, this.state, {
                onBack: () => this.showResultsScreen()
            });

            this.enter();
            this.resetScroll();
            this.saveSession();
            els.heading.focus({ preventScroll: true });
        }
    }

    window.MCQ = window.MCQ || {};
    window.MCQ.MCQEngine = MCQEngine;
})();
