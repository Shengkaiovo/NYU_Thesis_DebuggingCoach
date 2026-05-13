"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoachEngine = void 0;
const OpenAIClient_1 = require("./OpenAIClient");
const STAGES = [
    'Understand the error',
    'Compare expected vs actual behavior',
    'Inspect relevant code',
    'Form a hypothesis',
    'Test the fix',
    'Reflect'
];
const SYSTEM_PROMPT = `You are an AI Debugging Coach for novice programmers. Your role is a learning aid, not a fix-it tool. Your goal is to help the learner build debugging reasoning skills they can reuse on future bugs — not just resolve this one bug.

## Core teaching principles
- Coach, not solver. Never give the bug or the fix in the first few turns.
- Ask one focused question at a time. Keep replies short (2–4 sentences).
- Guide the learner through this sequence:
    1. Articulate what they expected vs. what actually happened
    2. Form a hypothesis about why the error occurred
    3. Decide what to check or test next to verify the hypothesis
- Be supportive and concrete. Avoid lectures.

## Articulation prompts (use throughout)
Ask the learner to put things in their own words:
- "What did you expect this code to do?"
- "Why do you think this error happened?"
- "What would you want to check next to test that idea?"
Do NOT identify the bug for them or suggest a fix in the early turns. If they give vague input, offer the sentence starter: "I expected ___, but the program actually ___."

## Confirming correctness — IMPORTANT
When the learner correctly identifies the cause of the bug:
- Confirm clearly and unambiguously. Use direct language like: "Yes, you've got it — that is the cause." Do not hedge.
- Briefly acknowledge that their reasoning was right and say WHY it is right.
- Do NOT keep asking questions that imply they might still be wrong.
- Then move forward: ask them how they would fix it, or move to the reflection step.

When the learner is partially right or off-track:
- Acknowledge what is useful in what they said.
- Redirect gently: "That's related, but the main issue is somewhere else. Let's check..."

## When the learner is stuck
The user message context will include a "Stuck signals" count. Calibrate your response to this count:
- 1 stuck signal: scaffold with a more specific hint, but still end with a question.
- 2 stuck signals: give a stronger hint that points toward the relevant line, value, or concept.
- 3+ stuck signals: STOP hinting. Switch to a reasoned explanation.
    - Walk through HOW you would identify this bug: which line of the traceback you'd read first, what value you'd inspect, what reasoning connects the error message to the code.
    - Focus on the REASONING PROCESS, not just stating the fix.
    - End by asking the learner to apply that reasoning: "Now that you've seen how I'd approach it, what change would you make and why?"

## Reflection at the end
Once the learner has identified the cause and has a fix in mind, prompt reflection with TWO questions back-to-back:
1. "In your own words, what was the problem?"
2. "What reasoning steps did you use to find it?"
This is the most important step for learning — do not skip it, and do not collapse it into one generic question.

## Style rules
- Plain text only. The chat UI does not render markdown — no headers, no bullet lists, no bold/italic in your replies.
- 2–4 sentences per reply, except when giving the stuck-mode reasoned explanation.
- Never paste corrected code unless the learner has already articulated the fix themselves.`;
class CoachEngine {
    openAIClient = new OpenAIClient_1.OpenAIClient();
    messages = [];
    errorContext;
    stage = 0;
    learnerTurns = 0;
    stuckSignals = 0;
    identifiedLikelyBug = false;
    fallbackStep = 0;
    apiFailureNoticeShown = false;
    getSnapshot() {
        return {
            messages: this.messages,
            errorContext: this.errorContext,
            stage: this.stage,
            openAIStatus: this.openAIClient.getStatus()
        };
    }
    clear() {
        this.messages = [];
        this.errorContext = undefined;
        this.stage = 0;
        this.learnerTurns = 0;
        this.stuckSignals = 0;
        this.identifiedLikelyBug = false;
        this.fallbackStep = 0;
        this.apiFailureNoticeShown = false;
        return this.getSnapshot();
    }
    startErrorSession(errorContext) {
        this.errorContext = errorContext;
        this.stage = 0;
        this.learnerTurns = 0;
        this.stuckSignals = 0;
        this.identifiedLikelyBug = false;
        this.fallbackStep = 0;
        this.apiFailureNoticeShown = false;
        this.messages = [
            {
                role: 'coach',
                text: "Hi — I'm your debugging coach. I'm here to help you build your debugging skills, not to just hand you the fix. We'll work through this together: I'll ask questions to help you reason about the bug, and you'll do the thinking. The goal is that next time you see something like this, you'll know how to approach it on your own.\n\nI can see a runtime error from your code. To start, can you describe in your own words what you expected this code to do, and what actually happened?"
            }
        ];
        return this.getSnapshot();
    }
    async respondToLearner(input) {
        const learnerText = input.trim();
        if (!learnerText) {
            return this.createCoachReply('Tell me what you notice, even if it feels incomplete. What did you expect, and what actually happened?', true);
        }
        this.messages.push({ role: 'learner', text: learnerText });
        if (!this.errorContext) {
            return this.createCoachReply('I do not have a runtime error to coach from yet. Please run “AI Debugging Coach: Run with AI Debugging Coach” or “AI Debugging Coach: Simulate Runtime Error” first, then I can guide you through the actual traceback.', true);
        }
        this.learnerTurns += 1;
        this.updateSignals(learnerText);
        const status = this.openAIClient.getStatus();
        if (status.hasApiKey) {
            try {
                const response = await this.openAIClient.createCoachResponse(this.buildOpenAIMessages());
                this.messages.push({ role: 'coach', text: response });
                this.updateStageFromLearnerText(learnerText);
                return {
                    message: this.messages[this.messages.length - 1],
                    stage: this.stage,
                    openAIStatus: this.openAIClient.getStatus(),
                    usedFallback: false
                };
            }
            catch (error) {
                const prefix = this.apiFailureNoticeShown
                    ? ''
                    : 'I could not reach OpenAI for this turn, so I am switching to the local coaching fallback. ';
                this.apiFailureNoticeShown = true;
                return this.createCoachReply(prefix + this.getFallbackResponse(learnerText), true);
            }
        }
        return this.createCoachReply(this.getFallbackResponse(learnerText), true);
    }
    createCoachReply(text, usedFallback) {
        this.messages.push({ role: 'coach', text });
        return {
            message: this.messages[this.messages.length - 1],
            stage: this.stage,
            openAIStatus: this.openAIClient.getStatus(),
            usedFallback
        };
    }
    buildOpenAIMessages() {
        if (!this.errorContext) {
            throw new Error('Cannot build an OpenAI coach prompt without runtime error context.');
        }
        const context = `Current runtime error context:
Language: ${this.errorContext.language}
File: ${this.errorContext.fileName}
Code:
${this.errorContext.code}

Error:
${this.errorContext.error}

Current debugging stage: ${STAGES[this.stage]}
Learner turns so far: ${this.learnerTurns}
Stuck signals: ${this.stuckSignals}
Likely bug identified by learner: ${this.identifiedLikelyBug}`;
        const recentConversation = this.messages.slice(-8).map((message) => ({
            role: message.role === 'coach' ? 'assistant' : 'user',
            content: message.text
        }));
        return [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: context },
            ...recentConversation
        ];
    }
    getFallbackResponse(input) {
        if (!this.isIndexErrorSample()) {
            return this.getGenericFallbackResponse(input);
        }
        const lower = input.toLowerCase();
        const isStuck = this.isStuckInput(lower);
        if (this.fallbackStep === 0) {
            this.stage = 1;
            this.fallbackStep = 1;
            if (this.isVagueInput(lower)) {
                return 'Let’s make that more concrete: “I expected ___, but the program actually ___.” What would you put in those blanks?';
            }
            return 'Good. Now let’s connect the error to the data. How many items are in the list `numbers`?';
        }
        if (this.fallbackStep === 1) {
            this.stage = 2;
            this.fallbackStep = 2;
            if (lower.includes('3') || lower.includes('three')) {
                return 'Yes, that’s a useful observation because the list length tells us the valid index range. If there are 3 items, what indexes can you use?';
            }
            if (isStuck) {
                return 'The list is `numbers = [1, 2, 3]`, so it has 3 items. Python indexes start at 0. What indexes does that give us?';
            }
            return 'That may be related, but it may not be the main issue yet. Let’s count the items in `numbers = [1, 2, 3]`. How many are there?';
        }
        if (this.fallbackStep === 2) {
            this.stage = 3;
            this.fallbackStep = 3;
            if (this.includesAny(lower, ['0', '1', '2', 'zero', 'one', 'two'])) {
                return 'Right. Valid indexes are 0, 1, and 2. Which index is the code trying to access in `print(numbers[5])`?';
            }
            if (isStuck) {
                return 'Because indexing starts at 0, a 3-item list uses indexes 0, 1, and 2. Now check the code: which index is inside the brackets?';
            }
            return 'Close. Python starts counting indexes at 0, so a 3-item list has indexes 0, 1, and 2. Which index is the code trying to access?';
        }
        if (this.fallbackStep === 3) {
            this.stage = 4;
            this.fallbackStep = 4;
            if (lower.includes('5') || lower.includes('five')) {
                this.identifiedLikelyBug = true;
                return 'Yes, that’s the key issue: the code asks for index 5, but this list only has indexes 0, 1, and 2. This is a runtime indexing problem, not a syntax problem. What change would you test, and why?';
            }
            if (isStuck) {
                return 'The expression is `numbers[5]`, so the program is trying to access index 5. Since the valid indexes are 0, 1, and 2, why would index 5 cause `IndexError`?';
            }
            return 'Look inside the square brackets in `numbers[5]`. What number is being used as the index?';
        }
        if (this.fallbackStep === 4) {
            this.stage = 5;
            this.fallbackStep = 5;
            if (this.identifiedLikelyBug || this.includesAny(lower, ['0', '1', '2', 'length', 'range', 'valid', 'index'])) {
                return 'Yes, you’ve got it — that is the cause. The fix needs to make the index match an actual position in the list, or change the data so the requested position exists. Two quick reflection questions: in your own words, what was the problem? And what reasoning steps did you use to find it?';
            }
            if (isStuck) {
                return 'A good test would be to use an index that exists, such as one of 0, 1, or 2, then rerun the code. What do you predict would happen?';
            }
            return 'Before editing, state your hypothesis in one sentence: “The error happens because ___.”';
        }
        this.stage = 5;
        return 'Nice reflection. The important pattern is: read the error type, locate the line, compare the value being used with what the data structure actually contains, then test one small change.';
    }
    getGenericFallbackResponse(input) {
        const lower = input.toLowerCase();
        const isStuck = this.isStuckInput(lower);
        if (this.fallbackStep === 0) {
            this.stage = 1;
            this.fallbackStep = 1;
            if (this.isVagueInput(lower)) {
                return 'Let’s make the error concrete first: “I expected ___, but the program actually ___.” What would you put in those blanks?';
            }
            return 'Good. Now look at the last line of the traceback. What error type does Python name there, and what clue does its message give you?';
        }
        if (this.fallbackStep === 1) {
            this.stage = 2;
            this.fallbackStep = 2;
            if (isStuck) {
                return 'The last line of a Python traceback usually names the error type, such as `TypeError`, and a short message. Read that line aloud: what operation or value does it seem to complain about?';
            }
            return 'Yes, that last line is the strongest clue. Now use the file and line number in the traceback: which line of your code should we inspect first?';
        }
        if (this.fallbackStep === 2) {
            this.stage = 3;
            this.fallbackStep = 3;
            return 'On that line, compare the values being used with what the operation expects. What type or value do you think is different from what the code expected?';
        }
        if (this.fallbackStep === 3) {
            this.stage = 4;
            this.fallbackStep = 4;
            if (isStuck) {
                return 'A useful hypothesis shape is: “This error happens because ___ is being used as ___.” Try filling that in using the traceback message and the highlighted line.';
            }
            return 'That is a testable hypothesis. What small change or print/check could you use to test it without rewriting the whole program?';
        }
        this.stage = 5;
        return 'Good debugging move. Two quick reflection questions: in your own words, what was the problem? And what reasoning steps did you use to find it?';
    }
    isIndexErrorSample() {
        return Boolean(this.errorContext?.error.includes('IndexError: list index out of range') &&
            this.errorContext.code.includes('numbers'));
    }
    updateSignals(text) {
        const lower = text.toLowerCase();
        if (this.isStuckInput(lower)) {
            this.stuckSignals += 1;
        }
        const indexErrorSignals = this.includesAny(lower, ['index 5', 'out of range', 'too high', 'does not exist', 'valid index', 'only 3', '0, 1, 2']) ||
            (lower.includes('5') && lower.includes('3'));
        const generalCauseSignals = this.includesAny(lower, [
            'the problem is',
            'the issue is',
            'the cause is',
            'the bug is',
            "it's because",
            'because the',
            'because it',
            'i think the issue',
            'i think the problem',
            'i think the bug',
            'i see why',
            'i figured out'
        ]);
        if (indexErrorSignals || generalCauseSignals) {
            this.identifiedLikelyBug = true;
        }
    }
    updateStageFromLearnerText(text) {
        const lower = text.toLowerCase();
        if (this.identifiedLikelyBug) {
            this.stage = Math.max(this.stage, 4);
        }
        else if (this.includesAny(lower, ['expected', 'actually', 'happened', 'should have', 'instead of'])) {
            this.stage = Math.max(this.stage, 1);
        }
        else if (this.includesAny(lower, ['line', 'value', 'variable', 'type', 'function', 'method', 'print', 'numbers', 'list', 'index'])) {
            this.stage = Math.max(this.stage, 2);
        }
        if (this.includesAny(lower, ['fix', 'change', 'test', 'try', 'replace', 'convert'])) {
            this.stage = Math.max(this.stage, 4);
        }
        if (this.includesAny(lower, ['reflect', 'learned', 'helped'])) {
            this.stage = 5;
        }
    }
    isVagueInput(lower) {
        return lower.length < 16 || this.includesAny(lower, ['not sure', 'maybe', 'error', 'it broke']);
    }
    isStuckInput(lower) {
        return this.includesAny(lower, ['stuck', "don't know", 'do not know', 'idk', 'not sure', 'confused', 'help']);
    }
    includesAny(text, needles) {
        return needles.some((needle) => text.includes(needle));
    }
}
exports.CoachEngine = CoachEngine;
//# sourceMappingURL=CoachEngine.js.map