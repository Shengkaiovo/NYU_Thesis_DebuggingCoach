(function () {
  const vscode = acquireVsCodeApi();

  const stages = [
    'Understand the error',
    'Compare expected vs actual behavior',
    'Inspect relevant code',
    'Form a hypothesis',
    'Test the fix',
    'Reflect'
  ];

  const els = {
    apiStatus: document.getElementById('apiStatus'),
    stageList: document.getElementById('stageList'),
    errorCard: document.getElementById('errorCard'),
    errorLanguage: document.getElementById('errorLanguage'),
    errorText: document.getElementById('errorText'),
    codeText: document.getElementById('codeText'),
    chatPanel: document.getElementById('chatPanel'),
    thinking: document.getElementById('thinking'),
    composer: document.getElementById('composer'),
    input: document.getElementById('messageInput'),
    sendButton: document.getElementById('sendButton'),
    clearButton: document.getElementById('clearButton')
  };

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type === 'state') {
      render(message.state);
    }

    if (message.type === 'thinking') {
      els.thinking.classList.toggle('hidden', !message.value);
      els.sendButton.disabled = Boolean(message.value);
    }
  });

  els.composer.addEventListener('submit', (event) => {
    event.preventDefault();
    sendCurrentMessage();
  });

  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendCurrentMessage();
    }
  });

  els.clearButton.addEventListener('click', () => {
    vscode.postMessage({ type: 'clearConversation' });
  });

  document.querySelectorAll('[data-prompt]').forEach((button) => {
    button.addEventListener('click', () => {
      const prompt = button.getAttribute('data-prompt');
      if (prompt) {
        vscode.postMessage({ type: 'sendMessage', text: prompt });
      }
    });
  });

  function sendCurrentMessage() {
    const text = els.input.value.trim();
    if (!text) {
      return;
    }

    els.input.value = '';
    vscode.postMessage({ type: 'sendMessage', text });
  }

  function render(state) {
    renderStatus(state.openAIStatus);
    renderStages(state.stage || 0);
    renderErrorContext(state.errorContext);
    renderMessages(state.messages || []);
    vscode.setState(state);
  }

  function renderStatus(status) {
    if (!status || !status.hasApiKey) {
      els.apiStatus.textContent = 'Local fallback mode: no OpenAI API key found';
      els.apiStatus.className = 'status-pill fallback';
      return;
    }

    const sourceLabel = status.source === 'environment' ? 'environment variable' : 'VS Code setting';
    els.apiStatus.textContent = `OpenAI mode: ${status.model} via ${sourceLabel}`;
    els.apiStatus.className = 'status-pill openai';
  }

  function renderStages(activeIndex) {
    els.stageList.innerHTML = '';
    stages.forEach((stage, index) => {
      const item = document.createElement('li');
      item.className = index === activeIndex ? 'active' : index < activeIndex ? 'complete' : '';

      const number = document.createElement('span');
      number.className = 'stage-number';
      number.textContent = String(index + 1);

      const label = document.createElement('span');
      label.textContent = stage;

      item.append(number, label);
      els.stageList.appendChild(item);
    });
  }

  function renderErrorContext(errorContext) {
    if (!errorContext) {
      els.errorCard.classList.add('hidden');
      els.errorLanguage.textContent = '';
      els.errorText.textContent = '';
      els.codeText.textContent = '';
      return;
    }

    els.errorCard.classList.remove('hidden');
    els.errorLanguage.textContent = `${errorContext.language} • ${errorContext.fileName}`;
    els.errorText.textContent = errorContext.error;
    els.codeText.textContent = errorContext.code;
  }

  function renderMessages(messages) {
    els.chatPanel.innerHTML = '';

    if (!messages.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Run “AI Debugging Coach: Simulate Runtime Error” to start the demo, or ask a debugging question here.';
      els.chatPanel.appendChild(empty);
      return;
    }

    messages.forEach((message) => {
      const bubble = document.createElement('article');
      bubble.className = `message ${message.role}`;

      const label = document.createElement('div');
      label.className = 'message-label';
      label.textContent = message.role === 'coach' ? 'Coach' : 'You';

      const text = document.createElement('div');
      text.className = 'message-text';
      text.textContent = message.text;

      bubble.append(label, text);
      els.chatPanel.appendChild(bubble);
    });

    els.chatPanel.scrollTop = els.chatPanel.scrollHeight;
  }

  const previousState = vscode.getState();
  if (previousState) {
    render(previousState);
  }

  vscode.postMessage({ type: 'ready' });
})();
