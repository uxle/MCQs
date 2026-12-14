window.MCQ = window.MCQ || {};

window.MCQ.QuizState = class QuizState {
    constructor() {
        this.questions = [];
        this.currentIdx = 0;
        this.correctCount = 0;
        this.wrongCount = 0;
        this.skippedCount = 0;
        this.answered = false;
        this.title = "Assessment";
        this.responses = [];
    }

    reset() {
        this.currentIdx = 0;
        this.correctCount = 0;
        this.wrongCount = 0;
        this.skippedCount = 0;
        this.answered = false;
        this.responses = new Array(this.questions.length).fill(null);
    }

    get completedCount() {
        let count = 0;
        for (let i = 0; i < this.responses.length; i++) {
            if (this.responses[i]) count++;
        }
        return count;
    }

    recomputeCounts() {
        let correct = 0;
        let wrong = 0;
        let skipped = 0;
        for (let i = 0; i < this.responses.length; i++) {
            const r = this.responses[i];
            if (!r) continue;
            if (r.skipped) skipped++;
            else if (r.isCorrect) correct++;
            else wrong++;
        }
        this.correctCount = correct;
        this.wrongCount = wrong;
        this.skippedCount = skipped;
    }

    recordAnswer(question, selectedIdx, correctIdx, idx = this.currentIdx) {
        const isCorrect = selectedIdx === correctIdx;
        this.answered = true;

        this.responses[idx] = {
            question: question.question,
            category: question.category || "General",
            selectedIdx,
            correctIdx,
            selectedText: question.options[selectedIdx],
            correctText: question.options[correctIdx],
            isCorrect,
            skipped: false
        };

        this.recomputeCounts();
        return isCorrect;
    }

    recordSkip(question, idx = this.currentIdx) {
        const existing = this.responses[idx];
        if (existing && !existing.skipped) return;

        this.answered = true;
        this.responses[idx] = {
            question: question.question,
            category: question.category || "General",
            selectedIdx: null,
            correctIdx: question.correct,
            selectedText: null,
            correctText: question.options[question.correct],
            isCorrect: false,
            skipped: true
        };

        this.recomputeCounts();
    }

    finalizeUnanswered() {
        for (let i = 0; i < this.questions.length; i++) {
            if (!this.responses[i]) {
                const q = this.questions[i];
                this.responses[i] = {
                    question: q.question,
                    category: q.category || "General",
                    selectedIdx: null,
                    correctIdx: q.correct,
                    selectedText: null,
                    correctText: q.options[q.correct],
                    isCorrect: false,
                    skipped: true
                };
            }
        }
        this.recomputeCounts();
    }

    nextSkippedIdx(afterIdx = this.currentIdx) {
        const total = this.questions.length;
        for (let offset = 1; offset <= total; offset++) {
            const idx = (afterIdx + offset) % total;
            const r = this.responses[idx];
            if (r && r.skipped) return idx;
        }
        return -1;
    }
};
