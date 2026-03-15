let state = {
  username: '',
  colour:   '#4fffb0',
  room:     'general',
  ws:       null,
};

const usernameInput = document.getElementById('username-input');
const joinBtn       = document.getElementById('join-btn');
const joinErr       = document.getElementById('join-err');
const msgInput      = document.getElementById('msg-input');
const sendBtn       = document.getElementById('send-btn');

const ROOMS = [
  { id:'general',    name:'general'    },
  { id:'algorithms', name:'algorithms' },
  { id:'graphs',     name:'graphs'     },
  { id:'random',     name:'random'     },
];

usernameInput.addEventListener('input', () => {
  const v = usernameInput.value.trim();
  joinErr.textContent = '';
  if (v.length < 2) { joinBtn.disabled = true; return; }
  if (/[^a-zA-Z0-9_\-]/.test(v)) {
    joinErr.textContent = 'Only letters, numbers, _ and - allowed';
    joinBtn.disabled = true;
    return;
  }
  joinBtn.disabled = false;
});

joinBtn.addEventListener('click', enterApp);
usernameInput.addEventListener('keydown', e => { if (e.key === 'Enter') enterApp(); });

function enterApp() {
  const username = usernameInput.value.trim();
  if (username.length < 2) return;
  state.username = username;

  const js = document.getElementById('join-screen');
  js.classList.add('hiding');
  js.addEventListener('animationend', () => js.remove(), { once: true });

  document.getElementById('app').style.display = 'flex';
  buildApp();
  connectWebSocket();
}

function buildApp() {
  document.getElementById('tb-room-name').textContent       = state.room;
  document.getElementById('ch-name').textContent            = state.room;
  document.getElementById('footer-initial').textContent     = state.username[0].toUpperCase();
  document.getElementById('footer-avatar').style.background = state.colour;
  document.getElementById('footer-username').textContent    = state.username;
  msgInput.disabled    = false;
  msgInput.placeholder = `Message #${state.room}...`;
  buildRoomList();
}

function buildRoomList() {
  const list = document.getElementById('room-list');
  list.innerHTML = '';
  ROOMS.forEach(r => {
    const div = document.createElement('div');
    div.className = 'room-entry' + (r.id === state.room ? ' active' : '');
    div.textContent = r.name;
    div.addEventListener('click', () => switchRoom(r));
    list.appendChild(div);
  });
}

function switchRoom(room) {
  state.room = room.id;
  document.getElementById('messages').innerHTML = '<div class="day-divider">Today</div>';
  document.getElementById('tb-room-name').textContent = room.name;
  document.getElementById('ch-name').textContent      = room.name;
  msgInput.placeholder = `Message #${room.name}...`;
  buildRoomList();
  if (state.ws) { state.ws.onclose = null; state.ws.close(); }
  connectWebSocket();
}

function connectWebSocket() {
  if (state.ws) { state.ws.onclose = null; state.ws.close(); state.ws = null; }

  const colour = state.colour.replace('#', '');
  const host   = location.host;
  const proto  = location.protocol === 'https:' ? 'wss' : 'ws';
  const url    = `${proto}://${host}/ws/${state.room}/${state.username}/${colour}`;
  state.ws     = new WebSocket(url);

  state.ws.onopen = () => {
    console.log('WS connected');
    sendBtn.disabled = false;
  };

  state.ws.onmessage = e => {
    const data = JSON.parse(e.data);
    handleMessage(data);
  };

  state.ws.onclose = () => {
    console.log('WS closed, reconnecting...');
    sendBtn.disabled = true;
    setTimeout(connectWebSocket, 2000);
  };

  state.ws.onerror = err => console.error('WS error', err);
}

function handleMessage(data) {
  if (data.type === 'history') {
    const box = document.getElementById('messages');
    box.innerHTML = '<div class="day-divider">Today</div>';
    data.messages.forEach(m => appendMessage(m));
    box.scrollTop = box.scrollHeight;
    return;
  }
  if (data.type === 'message') {
    appendMessage(data);
    clearTyping(data.username);
    return;
  }
  if (data.type === 'system') {
    appendSystem(data.text);
    if (data.users) updateOnlineUsers(data.users);
    return;
  }
  if (data.type === 'typing') {
    showTyping(data.username);
    return;
  }
}

function appendMessage(msg) {
  const box = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'message';
  div.innerHTML = `
    <div class="msg-avatar" style="background:${msg.colour}">${msg.username[0].toUpperCase()}</div>
    <div class="msg-body">
      <span class="msg-name" style="color:${msg.colour}">${msg.username}</span>
      <span class="msg-time">${msg.time}</span>
      <div class="msg-text">${escapeHtml(msg.text)}</div>
    </div>`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function appendSystem(text) {
  const box = document.getElementById('messages');
  const div = document.createElement('div');
  div.className = 'system-msg';
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function updateOnlineUsers(users) {
  const count = document.getElementById('online-count');
  const list  = document.getElementById('members-list');
  if (count) count.textContent = `${users.length} Online`;
  if (list) {
    list.innerHTML = '';
    users.forEach(u => {
      const div = document.createElement('div');
      div.className = 'member-entry';
      div.innerHTML = `<span class="member-dot" style="background:${u.colour}"></span>${u.username}`;
      list.appendChild(div);
    });
  }
}

let typingTimers = {};
function showTyping(username) {
  clearTimeout(typingTimers[username]);
  let el = document.getElementById(`typing-${username}`);
  if (!el) {
    el = document.createElement('div');
    el.id = `typing-${username}`;
    el.className = 'typing-indicator';
    el.textContent = `${username} is typing...`;
    document.getElementById('messages').appendChild(el);
  }
  typingTimers[username] = setTimeout(() => clearTyping(username), 3000);
}

function clearTyping(username) {
  const el = document.getElementById(`typing-${username}`);
  if (el) el.remove();
  clearTimeout(typingTimers[username]);
}

function sendMessage() {
  const text = msgInput.value.trim();
  if (!text || !state.ws || state.ws.readyState !== WebSocket.OPEN) return;
  state.ws.send(JSON.stringify({ type: 'message', text, time: now() }));
  msgInput.value = '';
}

sendBtn.addEventListener('click', sendMessage);
msgInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});

let typingSent = false;
msgInput.addEventListener('input', () => {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
  if (!typingSent) {
    state.ws.send(JSON.stringify({ type: 'typing' }));
    typingSent = true;
    setTimeout(() => { typingSent = false; }, 2000);
  }
});

const searchInput = document.getElementById('search-input');
if (searchInput) {
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      const q = searchInput.value.trim();
      if (!q) { renderSearchResults([]); return; }
      const res  = await fetch(`${location.protocol}//${location.host}/search/${state.room}?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      renderSearchResults(data);
    }, 300);
  });
}

function renderSearchResults(results) {
  const box = document.getElementById('search-results');
  if (!box) return;
  if (results.length === 0) { box.innerHTML = ''; return; }
  box.innerHTML = results.map(m =>
    `<div class="search-result">
      <span class="sr-name" style="color:${m.colour}">${m.username}</span>
      <span class="sr-time">${m.time}</span>
      <div class="sr-text">${escapeHtml(m.text)}</div>
    </div>`
  ).join('');
}

function now() {
  return new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}