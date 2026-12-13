let allTracks = new Array();
let displayedTracks = new Array();
let currentTrack = null;
let userLikes = new Array();
let userPlaylists = {};
let currentView = 'home';
let selectedArtist = '';
let selectedPlaylist = '';
let trackToAddToPlaylist = null;
let currentUser = localStorage.getItem('coolked_user');
let isRegisterMode = false;

const audioPlayer = document.getElementById('audio-player');
const btnPlay = document.getElementById('btn-play');
const progressBar = document.getElementById('progress-bar');
const currentTimeEl = document.getElementById('current-time');
const durationEl = document.getElementById('duration');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const playerLikeBtn = document.getElementById('player-like-btn');
const artistBanner = document.getElementById('artist-banner');
const pageTitle = document.getElementById('page-title');

const defaultCover = "data:image/svg+xml;utf8,<svg xmlns='http://w3.org' width='200' height='200'><rect width='200' height='200' fill='%231DB954'/><text x='50%' y='54%' font-size='70' text-anchor='middle' fill='white' font-family='sans-serif'>♪</text></svg>";


async function initApp() {
    if (currentUser) {
        const res = await fetch(`/api/user/${encodeURIComponent(currentUser)}`);
        if (res.ok) {
            const data = await res.json();
            userLikes = data.likes || new Array();
            userPlaylists = data.playlists || {};
        }
    }
    renderPlaylistsSidebar();
    await loadTracks();
}

async function loadTracks() {
    try {
        const response = await fetch('/api/tracks');
        allTracks = await response.json();
        renderTracks();
    } catch (error) {
        console.error('Ошибка загрузки треков:', error);
    }
}

function openArtistPage(artistName) {
    currentView = 'artist';
    selectedArtist = artistName;
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    renderTracks();
}

function renderTracks() {
    const grid = document.getElementById('tracks-grid');
    const query = searchInput.value.trim().toLowerCase();
    grid.innerHTML = '';
    artistBanner.classList.add('hidden');
    pageTitle.classList.remove('hidden');

    let filtered = [...allTracks];

    if (currentView === 'favorites') {
        pageTitle.textContent = '❤️ Любимые треки';
        filtered = filtered.filter(t => userLikes.includes(t.id));
    } else if (currentView === 'playlist') {
        pageTitle.textContent = `💿 Плейлист: ${selectedPlaylist}`;
        const ids = userPlaylists[selectedPlaylist] || new Array();
        filtered = filtered.filter(t => ids.includes(t.id));
    } else if (currentView === 'artist') {
        pageTitle.classList.add('hidden');
        artistBanner.classList.remove('hidden');
        filtered = filtered.filter(t => t.artist.toLowerCase() === selectedArtist.toLowerCase());
        const totalPlays = filtered.reduce((sum, t) => sum + (t.plays || 0), 0);
        document.getElementById('artist-banner-name').textContent = selectedArtist;
        document.getElementById('artist-avatar').textContent = selectedArtist[0].toUpperCase();
        document.getElementById('artist-banner-stats').textContent = `Треков: ${filtered.length} • Прослушиваний: ${totalPlays}`;
    } else {
        pageTitle.textContent = 'Популярные треки';
    }

    if (query) {
        if (query.startsWith('#')) {
            const targetId = parseInt(query.slice(1), 10);
            filtered = filtered.filter(t => t.id === targetId);
        } else {
            filtered = filtered.filter(t =>
                t.title.toLowerCase().includes(query) ||
                t.artist.toLowerCase().includes(query) ||
                String(t.id) === query
            );
        }
    }

    displayedTracks = filtered;

    if (filtered.length === 0) {
        grid.innerHTML = `<p style="color: #b3b3b3;">Здесь пока пусто...</p>`;
        return;
    }

    filtered.forEach((track) => {
        const card = document.createElement('div');
        card.className = 'track-card';
        const cover = (!track.cover_url || track.cover_url.includes('placeholder.com')) ? defaultCover : track.cover_url;
        const isLiked = userLikes.includes(track.id);

        card.innerHTML = `
            <span class="track-id-badge">#${track.id}</span>
            <img src="${cover}" alt="${track.title}">
            <h3>${track.title}</h3>
            <div class="card-footer">
                <div>
                    <p class="clickable-artist">${track.artist}</p>
                    <div class="play-count">▶ ${track.plays || 0}</div>
                </div>
                <div class="card-actions">
                    <button class="add-pl-btn" title="В плейлист">+</button>
                    <button class="like-btn" title="Нравится">${isLiked ? '❤️' : '🤍'}</button>
                </div>
            </div>
        `;

        card.querySelector('.clickable-artist').addEventListener('click', (e) => {
            e.stopPropagation();
            openArtistPage(track.artist);
        });

        card.querySelector('.add-pl-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            openAddToPlaylistModal(track.id);
        });

        card.querySelector('.like-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            toggleLike(track.id);
        });

        card.addEventListener('click', () => playTrack(track));
        grid.appendChild(card);
    });
}

function renderPlaylistsSidebar() {
    const list = document.getElementById('playlists-list');
    list.innerHTML = '';
    Object.keys(userPlaylists).forEach(name => {
        const div = document.createElement('div');
        div.className = 'playlist-item';
        div.textContent = `💿 ${name}`;
        div.addEventListener('click', () => {
            currentView = 'playlist';
            selectedPlaylist = name;
            renderTracks();
        });
        list.appendChild(div);
    });
}

document.getElementById('create-playlist-btn').addEventListener('click', async () => {
    if (!currentUser) {
        authModal.classList.remove('hidden');
        return;
    }
    const name = prompt('Название нового плейлиста:');
    if (!name || !name.trim()) return;

    const formData = new FormData();
    formData.append('username', currentUser);
    formData.append('name', name.trim());

    const res = await fetch('/api/playlists/create', { method: 'POST', body: formData });
    if (res.ok) {
        const data = await res.json();
        userPlaylists = data.playlists;
        renderPlaylistsSidebar();
    }
});

const playlistModal = document.getElementById('playlist-modal');
function openAddToPlaylistModal(trackId) {
    if (!currentUser) {
        authModal.classList.remove('hidden');
        return;
    }
    trackToAddToPlaylist = trackId;
    const container = document.getElementById('modal-playlists-choices');
    container.innerHTML = '';

    const names = Object.keys(userPlaylists);
    if (names.length === 0) {
        container.innerHTML = `<p style="color:#b3b3b3; font-size:14px;">У тебя пока нет плейлистов. Нажми ➕ слева в меню, чтобы создать первый!</p>`;
    } else {
        names.forEach(name => {
            const btn = document.createElement('button');
            btn.className = 'choice-btn';
            btn.textContent = `💿 ${name}`;
            btn.addEventListener('click', async () => {
                const formData = new FormData();
                formData.append('username', currentUser);
                formData.append('name', name);
                formData.append('track_id', trackToAddToPlaylist);
                const res = await fetch('/api/playlists/add', { method: 'POST', body: formData });
                if (res.ok) {
                    const data = await res.json();
                    userPlaylists = data.playlists;
                    playlistModal.classList.add('hidden');
                }
            });
            container.appendChild(btn);
        });
    }
    playlistModal.classList.remove('hidden');
}

document.getElementById('close-playlist-modal').addEventListener('click', () => {
    playlistModal.classList.add('hidden');
});

async function toggleLike(trackId) {
    if (!currentUser) {
        authModal.classList.remove('hidden');
        return;
    }
    const formData = new FormData();
    formData.append('username', currentUser);
    formData.append('track_id', trackId);

    const res = await fetch('/api/like', { method: 'POST', body: formData });
    if (res.ok) {
        const data = await res.json();
        userLikes = data.likes;
        renderTracks();
        updatePlayerLikeUI();
    }
}

function updatePlayerLikeUI() {
    if (!currentTrack) return;
    playerLikeBtn.classList.remove('hidden');
    playerLikeBtn.textContent = userLikes.includes(currentTrack.id) ? '❤️' : '🤍';
}

playerLikeBtn.addEventListener('click', () => {
    if (currentTrack) toggleLike(currentTrack.id);
});

document.getElementById('nav-home').addEventListener('click', (e) => {
    e.preventDefault();
    currentView = 'home';
    renderTracks();
});

document.getElementById('back-to-home-btn').addEventListener('click', () => {
    currentView = 'home';
    renderTracks();
});

document.getElementById('nav-favorites').addEventListener('click', (e) => {
    e.preventDefault();
    if (!currentUser) {
        authModal.classList.remove('hidden');
        return;
    }
    currentView = 'favorites';
    renderTracks();
});

searchInput.addEventListener('input', () => {
    clearSearchBtn.classList.toggle('hidden', searchInput.value === '');
    renderTracks();
});

clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    renderTracks();
});

searchInput.addEventListener('keydown', (e) => {
if (e.key === 'Enter' && displayedTracks.length > 0) {
playTrack(displayedTracks[0]);
}
});
let lastOnePressTime = 0;
document.addEventListener('keydown', (e) => {
if (e.target.tagName === 'INPUT') return;
if (e.key === '1') {
const now = Date.now();
if (now - lastOnePressTime < 450) {
e.preventDefault();
searchInput.focus();
searchInput.select();
}
lastOnePressTime = now;
}
});
function playTrack(track) {
currentTrack = track;
const cover = (!track.cover_url || track.cover_url.includes('placeholder.com')) ? defaultCover : track.cover_url;
const playerCover = document.getElementById('player-cover');
playerCover.src = cover;
playerCover.classList.remove('hidden');
document.getElementById('player-title').textContent = track.title;
const pArtist = document.getElementById('player-artist');
pArtist.textContent = track.artist;
pArtist.onclick = () => openArtistPage(track.artist);
updatePlayerLikeUI();
audioPlayer.src = track.file_url;
audioPlayer.play();
btnPlay.textContent = '⏸';
    fetch(`/api/play/${track.id}`, { method: 'POST' })
        .then(res => res.json())
        .then(data => {
            track.plays = data.plays;
            renderTracks();
        });
}

btnPlay.addEventListener('click', () => {
    if (!audioPlayer.src && displayedTracks.length > 0) {
        playTrack(displayedTracks[0]);
        return;
    }
    if (audioPlayer.paused) {
        audioPlayer.play();
        btnPlay.textContent = '⏸';
    } else {
        audioPlayer.pause();
        btnPlay.textContent = '▶';
    }
});

btnPlay.addEventListener('click', () => {
if (!audioPlayer.src && displayedTracks.length > 0) {
playTrack(displayedTracks[0]);
return;
}
if (audioPlayer.paused) {
audioPlayer.play();
btnPlay.textContent = '⏸';
    } else {
        audioPlayer.pause();
        btnPlay.textContent = '▶';
    }
});

document.getElementById('btn-next').addEventListener('click', () => {
    if (displayedTracks.length === 0) return;
    const idx = displayedTracks.findIndex(t => currentTrack && t.id === currentTrack.id);
    playTrack(displayedTracks[(idx + 1) % displayedTracks.length]);
});

document.getElementById('btn-prev').addEventListener('click', () => {
    if (displayedTracks.length === 0) return;
    const idx = displayedTracks.findIndex(t => currentTrack && t.id === currentTrack.id);
    playTrack(displayedTracks[(idx - 1 + displayedTracks.length) % displayedTracks.length]);
});

audioPlayer.addEventListener('ended', () => document.getElementById('btn-next').click());

function formatTime(sec) {
    if (isNaN(sec)) return '0:00';
    const minutes = Math.floor(sec / 60);
    const seconds = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
}

audioPlayer.addEventListener('timeupdate', () => {
if (audioPlayer.duration) {
progressBar.value = (audioPlayer.currentTime / audioPlayer.duration) * 100;
currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
durationEl.textContent = formatTime(audioPlayer.duration);
}
});
progressBar.addEventListener('input', () => {
if (audioPlayer.duration) {
audioPlayer.currentTime = (progressBar.value / 100) * audioPlayer.duration;
}
});
document.getElementById('volume-bar').addEventListener('input', (e) => {
audioPlayer.volume = e.target.value;
});
const modal = document.getElementById('upload-modal');
document.getElementById('nav-upload').addEventListener('click', (e) => {
e.preventDefault();
if (!currentUser) {
authModal.classList.remove('hidden');
return;
}
document.getElementById('artist-input').value = currentUser;
modal.classList.remove('hidden');
});
document.getElementById('close-modal').addEventListener('click', () => modal.classList.add('hidden'));
document.getElementById('upload-form').addEventListener('submit', async (e) => {
e.preventDefault();
const formData = new FormData(e.target);
const response = await fetch('/api/upload', { method: 'POST', body: formData });
if (response.ok) {
e.target.reset();
modal.classList.add('hidden');
await loadTracks();
} else {
alert('Ошибка при загрузке трека');
}
});
const authModal = document.getElementById('auth-modal');
const authArea = document.getElementById('auth-area');
const authError = document.getElementById('auth-error');
function updateAuthUI() {
if (currentUser) {
authArea.innerHTML = <div class="user-badge"> <span>👤 ${currentUser}</span> <button id="logout-btn" class="btn-cancel" style="padding: 4px 10px; font-size: 12px;">Выйти</button> </div>;
document.getElementById('logout-btn').addEventListener('click', () => {
localStorage.removeItem('coolked_user');
currentUser = null;
userLikes = new Array();
userPlaylists = {};
currentView = 'home';
updateAuthUI();
renderPlaylistsSidebar();
renderTracks();
});
} else {
authArea.innerHTML = <button id="open-auth-btn" class="btn-green" style="padding: 10px 20px;">Войти / Регистрация</button>;
document.getElementById('open-auth-btn').addEventListener('click', () => {
authError.classList.add('hidden');
authModal.classList.remove('hidden');
});
}
}
document.getElementById('toggle-auth-mode').addEventListener('click', (e) => {
e.preventDefault();
isRegisterMode = !isRegisterMode;
authError.classList.add('hidden');
document.getElementById('auth-title').textContent = isRegisterMode ? 'Регистрация' : 'Вход в аккаунт';
document.getElementById('auth-submit-btn').textContent = isRegisterMode ? 'Создать аккаунт' : 'Войти';
document.getElementById('auth-switch-text').textContent = isRegisterMode ? 'Уже есть аккаунт?' : 'Нет аккаунта?';
e.target.textContent = isRegisterMode ? 'Войти' : 'Зарегистрироваться';
});
document.getElementById('close-auth-modal').addEventListener('click', () => authModal.classList.add('hidden'));
document.getElementById('auth-form').addEventListener('submit', async (e) => {
e.preventDefault();
const formData = new FormData(e.target);
const endpoint = isRegisterMode ? '/api/register' : '/api/login';
const response = await fetch(endpoint, { method: 'POST', body: formData });
const data = await response.json();
if (response.ok) {
currentUser = data.username;
userLikes = data.likes || new Array();
userPlaylists = data.playlists || {};
localStorage.setItem('coolked_user', currentUser);
e.target.reset();
authModal.classList.add('hidden');
updateAuthUI();
renderPlaylistsSidebar();
renderTracks();
} else {
authError.textContent = data.detail || 'Ошибка авторизации';
authError.classList.remove('hidden');
}
});
updateAuthUI();
initApp();