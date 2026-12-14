(function () {
function renderQuizView(rootEl) {
    const I = window.MCQ.icon;
    rootEl.innerHTML = `
        <div class="screen screen-quiz">
            <div class="progress">
                <div class="progress-track" id="progress-track" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuenow="1" aria-valuemax="1"></div>
            </div>

            <div class="quiz-main">
                <div class="quiz-q">
                    <div class="quiz-meta">
                        <button type="button" class="progress-label" id="progress-label" aria-label="Jump to question" title="Jump to any question"><b>1</b> / 1</button>
                        <div class="quiz-meta-tags">
                            <button type="button" class="chip-skip" id="skipped-pill" hidden><span class="chip-skip-pill"></span></button>
                            <span class="chip" id="category-chip" hidden></span>
                        </div>
                    </div>
                    <div class="question-text" id="question-text" role="heading" aria-level="1" tabindex="-1"></div>
                </div>
                <div class="quiz-a">
                    <div class="options-stack" id="options-stack"></div>
                    <div class="rationale-card" id="rationale-card" hidden>
                        <p class="rationale-title"></p>
                        <div class="rationale-text" id="rationale-text"></div>
                    </div>
                </div>
            </div>

            <div class="card-footer">
                <button type="button" class="action-btn quiz-back-btn" id="prev-btn" aria-label="Previous question" hidden>${I("back")}<span>Back</span></button>
                <span class="kbd-hint" id="kbd-hint"></span>
                <button type="button" class="btn-primary" id="next-btn" data-mode="skip">Skip</button>
            </div>
        </div>
    `;

    return {
        progressTrack: rootEl.querySelector("#progress-track"),
        progressLabel: rootEl.querySelector("#progress-label"),
        skippedPill: rootEl.querySelector("#skipped-pill"),
        categoryChip: rootEl.querySelector("#category-chip"),
        questionText: rootEl.querySelector("#question-text"),
        optionsStack: rootEl.querySelector("#options-stack"),
        rationaleCard: rootEl.querySelector("#rationale-card"),
        prevBtn: rootEl.querySelector("#prev-btn"),
        kbdHint: rootEl.querySelector("#kbd-hint"),
        nextBtn: rootEl.querySelector("#next-btn")
    };
}

window.MCQ = window.MCQ || {};
window.MCQ.renderQuizView = renderQuizView;
})();
