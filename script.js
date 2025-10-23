// Socket.io bağlantısı
let socket;
let reconnectAttempts = 0;
const maxReconnectAttempts = 5;
let reconnectTimeout;

// DOM elementleri
const messagesContainer = document.getElementById('messages');
const usernameInput = document.getElementById('username');
const joinBtn = document.getElementById('join-btn');
const messageInput = document.getElementById('message');
const sendBtn = document.getElementById('send-btn');
const usernameDisplay = document.getElementById('username-display');
const onlineCount = document.getElementById('online-count');
const connectionStatus = document.getElementById('connection-status');
const usernameSection = document.getElementById('username-input');
const messageSection = document.getElementById('message-input');

// Kullanıcı bilgileri
let currentUsername = '';
let isJoined = false;
let isConnected = false;

// Sayfa yüklendiğinde
document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Chat uygulaması başlatılıyor...');
    
    // Enter tuşu ile katılma
    usernameInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && isConnected) {
            joinChat();
        }
    });

    // Enter tuşu ile mesaj gönderme
    messageInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && isConnected) {
            sendMessage();
        }
    });

    // Buton event listeners
    joinBtn.addEventListener('click', joinChat);
    sendBtn.addEventListener('click', sendMessage);
    
    // Socket bağlantısını başlat
    connectSocket();
});

// Socket bağlantısı kurma
function connectSocket() {
    console.log('🔌 Socket bağlantısı kuruluyor...');
    updateConnectionStatus('connecting', 'Bağlanıyor...');
    
    try {
        socket = io({
            transports: ['websocket', 'polling'],
            timeout: 10000,
            forceNew: true
        });
        
        setupSocketEvents();
    } catch (error) {
        console.error('Socket bağlantı hatası:', error);
        handleConnectionError();
    }
}

// Socket event'lerini ayarla
function setupSocketEvents() {
    // Bağlantı kuruldu
    socket.on('connect', function() {
        console.log('✅ Server\'a bağlandı:', socket.id);
        isConnected = true;
        reconnectAttempts = 0;
        updateConnectionStatus('connected', 'Bağlı');
        joinBtn.disabled = false;
        
        // Eğer kullanıcı daha önce katılmışsa tekrar katıl
        if (isJoined && currentUsername) {
            socket.emit('user-join', currentUsername);
        }
    });

    // Bağlantı kesildi
    socket.on('disconnect', function(reason) {
        console.log('❌ Server bağlantısı kesildi:', reason);
        isConnected = false;
        updateConnectionStatus('disconnected', 'Bağlantı kesildi');
        joinBtn.disabled = true;
        
        // Otomatik yeniden bağlanma
        if (reconnectAttempts < maxReconnectAttempts) {
            scheduleReconnect();
        }
    });

    // Bağlantı hatası
    socket.on('connect_error', function(error) {
        console.error('❌ Bağlantı hatası:', error);
        isConnected = false;
        updateConnectionStatus('disconnected', 'Bağlantı hatası');
        joinBtn.disabled = true;
        handleConnectionError();
    });

    // Bağlantı onayı
    socket.on('connected', function(data) {
        console.log('✅ Bağlantı onayı:', data.message);
        addSystemMessage(data.message);
    });

    // Kullanıcı sayısı güncelleme
    socket.on('user-count', function(count) {
        onlineCount.textContent = `${count} kullanıcı online`;
    });

    // Chat mesajı
    socket.on('chat-message', function(data) {
        const isOwn = data.username === currentUsername;
        addMessage(data, isOwn);
    });

    // Kullanıcı katıldı
    socket.on('user-joined', function(username) {
        if (username !== currentUsername) {
            addSystemMessage(`${username} chat'e katıldı`);
        }
    });

    // Kullanıcı ayrıldı
    socket.on('user-left', function(username) {
        addSystemMessage(`${username} chat'ten ayrıldı`);
    });

    // Hata mesajı
    socket.on('error', function(error) {
        console.error('Server hatası:', error);
        addSystemMessage(`Hata: ${error}`);
    });

    // Ping-pong
    socket.on('pong', function() {
        console.log('🏓 Pong alındı');
    });

    // Mesaj geçmişi
    socket.on('message-history', function(history) {
        console.log('📜 Mesaj geçmişi alındı:', history.length, 'mesaj');
        messagesContainer.innerHTML = '';
        
        if (history.length === 0) {
            addWelcomeMessage();
        } else {
            history.forEach(data => {
                const isOwn = data.username === currentUsername;
                addMessage(data, isOwn);
            });
        }
    });
}

// Bağlantı durumunu güncelle
function updateConnectionStatus(status, text) {
    connectionStatus.className = `connection-status ${status}`;
    connectionStatus.textContent = text;
}

// Bağlantı hatası yönetimi
function handleConnectionError() {
    if (reconnectAttempts < maxReconnectAttempts) {
        scheduleReconnect();
    } else {
        addSystemMessage('Maksimum yeniden bağlanma denemesi aşıldı. Lütfen sayfayı yenileyin.');
        updateConnectionStatus('disconnected', 'Bağlantı başarısız');
    }
}

// Yeniden bağlanma planlama
function scheduleReconnect() {
    if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
    }
    
    reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000); // Max 30 saniye
    
    console.log(`🔄 ${delay/1000} saniye sonra yeniden bağlanma denemesi ${reconnectAttempts}/${maxReconnectAttempts}`);
    updateConnectionStatus('connecting', `${delay/1000}s sonra yeniden bağlanıyor...`);
    
    reconnectTimeout = setTimeout(() => {
        console.log('🔄 Yeniden bağlanma denemesi...');
        connectSocket();
    }, delay);
}

// Chat'e katılma fonksiyonu
function joinChat() {
    if (!isConnected) {
        addSystemMessage('Sunucuya bağlanılamıyor. Lütfen bekleyin...');
        return;
    }
    
    const username = usernameInput.value.trim();
    
    if (username.length < 2) {
        addSystemMessage('Kullanıcı adı en az 2 karakter olmalıdır!');
        return;
    }
    
    if (username.length > 20) {
        addSystemMessage('Kullanıcı adı en fazla 20 karakter olabilir!');
        return;
    }
    
    currentUsername = username;
    usernameDisplay.textContent = username;
    
    // Server'a kullanıcı adını gönder
    socket.emit('user-join', username);
    
    // UI'yi güncelle
    usernameSection.style.display = 'none';
    messageSection.style.display = 'block';
    messageInput.focus();
    
    isJoined = true;
    
    addSystemMessage(`${username} olarak chat'e katıldınız!`);
}

// Mesaj gönderme fonksiyonu
function sendMessage() {
    if (!isConnected || !isJoined) {
        addSystemMessage('Sunucuya bağlı değilsiniz!');
        return;
    }
    
    const message = messageInput.value.trim();
    
    if (message.length === 0) return;
    
    if (message.length > 500) {
        addSystemMessage('Mesaj en fazla 500 karakter olabilir!');
        return;
    }
    
    // Server'a mesajı gönder
    socket.emit('chat-message', {
        username: currentUsername,
        message: message
    });
    
    // Input'u temizle
    messageInput.value = '';
}

// Mesaj ekleme fonksiyonu
function addMessage(data, isOwn = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;
    
    const messageInfo = document.createElement('div');
    messageInfo.className = 'message-info';
    messageInfo.textContent = `${data.username} • ${new Date().toLocaleTimeString('tr-TR', { 
        hour: '2-digit', 
        minute: '2-digit' 
    })}`;
    
    const messageText = document.createElement('div');
    messageText.className = 'message-text';
    messageText.textContent = data.message;
    
    messageDiv.appendChild(messageInfo);
    messageDiv.appendChild(messageText);
    
    messagesContainer.appendChild(messageDiv);
    
    // Scroll'u en alta getir
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Sistem mesajı ekleme fonksiyonu
function addSystemMessage(message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message system';
    messageDiv.textContent = message;
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// Hoş geldin mesajı ekleme
function addWelcomeMessage() {
    const welcomeDiv = document.createElement('div');
    welcomeDiv.className = 'welcome-message';
    welcomeDiv.innerHTML = `
        <i class="fas fa-rocket"></i>
        <p>Hoş geldiniz! Chat'e katılmak için kullanıcı adınızı girin.</p>
    `;
    messagesContainer.appendChild(welcomeDiv);
}

// Sayfa kapatılırken kullanıcıyı çıkar
window.addEventListener('beforeunload', function() {
    if (isJoined && socket && isConnected) {
        socket.emit('user-leave', currentUsername);
    }
});

// Sayfa görünürlük değişikliği
document.addEventListener('visibilitychange', function() {
    if (document.hidden) {
        console.log('📱 Sayfa gizlendi');
    } else {
        console.log('📱 Sayfa görünür');
        // Sayfa tekrar görünür olduğunda ping gönder
        if (socket && isConnected) {
            socket.emit('ping');
        }
    }
});

// Periyodik ping gönderme
setInterval(() => {
    if (socket && isConnected) {
        socket.emit('ping');
    }
}, 30000); // 30 saniyede bir

console.log('✅ Chat script yüklendi');
