# AI Debugging Coach

A thesis prototype VS Code extension for novice programmers. It opens a sidebar Webview called **AI Debugging Coach** and guides learners through debugging reasoning instead of immediately giving corrected code.

## Setup

```bash
npm install
npm run compile
```

## Run In Extension Development Host

1. Open this folder in VS Code.
2. Run `npm install`.
3. Press `F5`, or open **Run and Debug** and choose **Run Extension**.
4. In the Extension Development Host window, open the Command Palette and run **AI Debugging Coach: Open Coach**.

## OpenAI API Key

The extension never hardcodes the API key.

Preferred option:

```bash
export OPENAI_API_KEY="your_api_key_here"
code .
```

Launch VS Code from the same terminal so the Extension Development Host inherits the variable.

Prototype/demo option:

1. Run **AI Debugging Coach: Set OpenAI API Key**.
2. Paste the key into the password input.
3. The key is saved in the VS Code user setting `aiDebuggingCoach.openaiApiKey`.

The environment variable `OPENAI_API_KEY` takes priority over the VS Code setting.

## Switch Model

Run **AI Debugging Coach: Switch Model** and choose:

- `gpt-4.1-nano` for the lower-cost default.
- `gpt-4.1-mini` for stronger responses.

You can also edit the setting directly:

```json
"aiDebuggingCoach.model": "gpt-4.1-mini"
```

## Trigger The Demo Runtime Error

In the Extension Development Host window, run:

**AI Debugging Coach: Simulate Runtime Error**

The sidebar opens and displays this sample Python context:

```python
numbers = [1, 2, 3]
print(numbers[5])
```

```text
Traceback (most recent call last):
  File "main.py", line 2, in <module>
    print(numbers[5])
IndexError: list index out of range
```

## Run A Real Python File With The Coach

The extension cannot reliably read arbitrary text from a normal VS Code terminal after you run commands there. For a stable thesis-demo path, use the coach runner:

1. Open a `.py` file.
2. Run **AI Debugging Coach: Run with AI Debugging Coach**.
3. The extension runs the active file with `python3 -u`.
4. If Python prints a traceback, the coach sidebar opens automatically and shows the detected error card.

If your machine needs a different Python command, set:

```json
"aiDebuggingCoach.pythonCommand": "python3"
```

For example, a file with a `TypeError` traceback will be captured and sent to the OpenAI coach when an API key is configured. Without an API key, the local fallback gives a more general debugging scaffold for non-`IndexError` errors.

## Test The Full Demo Flow

1. Run **AI Debugging Coach: Simulate Runtime Error**.
2. Confirm the error context card appears in the sidebar.
3. Answer the first coach question, for example: “I expected it to print a number, but it crashed.”
4. Continue with the coach prompts about list length, valid indexes, and index `5`.
5. Try the quick-start buttons, especially **Check my reasoning** and **I’m stuck**.
6. Run **AI Debugging Coach: Clear Conversation** to reset the sidebar.
7. Test once with no API key to verify fallback mode, then test with an API key to verify OpenAI mode.
8. Open a Python file with a runtime error and run **AI Debugging Coach: Run with AI Debugging Coach** to test real traceback capture.

## Commands

- **AI Debugging Coach: Open Coach**
- **AI Debugging Coach: Simulate Runtime Error**
- **AI Debugging Coach: Run with AI Debugging Coach**
- **AI Debugging Coach: Clear Conversation**
- **AI Debugging Coach: Set OpenAI API Key**
- **AI Debugging Coach: Switch Model**

## Known MVP Limitations

- Runtime error detection supports a stable simulated Python `IndexError` scenario plus a coach-owned Python runner for the active file.
- The extension does not reliably intercept arbitrary output from an already-open VS Code terminal.
- The local fallback is strongest for the sample `IndexError`; for other errors it provides a general debugging scaffold.
- The extension does not auto-fix code or insert corrected code.
- Conversation history sent to OpenAI is limited to keep token usage low.
- The stage indicator uses lightweight heuristics, so it is demo-oriented rather than a full learner model.

## Future Terminal Detection Improvements

A stronger version could watch VS Code task output, terminal shell integration data, debug adapter events, or language-specific test runner output. The next useful step would be to capture recent terminal text, classify whether it contains a runtime error, extract the error type, file, line, stack trace, and nearby code, then pass that structured context into the same coach engine.
