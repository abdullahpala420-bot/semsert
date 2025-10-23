const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const cors = require('cors');

const app = express();
const server = http.createServer(app);

// CORS ayarları
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  },
  transports: ['websocket', 'polling']
});

// Port ayarı
const PORT = process.env.PORT || 3000;

// CORS middleware
app.use(cors({
  origin: "*",
  credentials: true
}));

// Static dosyaları serve et
app.use(express.static(__dirname));

// Ana sayfa
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Kullanıcı sayısı ve mesaj geçmişi
let connectedUsers = new Map();
let messageHistory = [];
const MAX_MESSAGE_HISTORY = 100;

// Socket.io bağlantı yönetimi
io.on('connection', (socket) => {
    console.log('✅ Yeni kullanıcı bağlandı:', socket.id);
    
    // Kullanıcı sayısını güncelle
    updateUserCount();
    
    // Mesaj geçmişini gönder
    socket.emit('message-history', messageHistory);
    
    // Bağlantı onayı gönder
    socket.emit('connected', { message: 'Server\'a başarıyla bağlandınız!' });
    
    // Kullanıcı katılma
    socket.on('user-join', (username) => {
        try {
            // Kullanıcı adı kontrolü
            if (!username || username.trim().length < 2 || username.trim().length > 20) {
                socket.emit('error', 'Geçersiz kullanıcı adı');
                return;
            }
            
            // Kullanıcı adı temizleme
            const cleanUsername = username.trim();
            
            // Kullanıcı bilgilerini kaydet
            connectedUsers.set(socket.id, {
                username: cleanUsername,
                joinTime: new Date()
            });
            
            // Socket'e kullanıcı adını kaydet
            socket.username = cleanUsername;
            
            console.log(`👤 ${cleanUsername} chat'e katıldı`);
            
            // Diğer kullanıcılara bildir
            socket.broadcast.emit('user-joined', cleanUsername);
            
            // Hoş geldin mesajı
            const welcomeMessage = {
                username: 'Sistem',
                message: `${cleanUsername} chat'e hoş geldin!`,
                timestamp: new Date()
            };
            
            socket.emit('chat-message', welcomeMessage);
            
        } catch (error) {
            console.error('User join error:', error);
            socket.emit('error', 'Kullanıcı katılımında hata oluştu');
        }
    });
    
    // Mesaj gönderme
    socket.on('chat-message', (data) => {
        try {
            const user = connectedUsers.get(socket.id);
            
            if (!user || !data.message || data.message.trim().length === 0) {
                return;
            }
            
            // Mesaj temizleme
            const cleanMessage = data.message.trim();
            
            if (cleanMessage.length > 500) {
                socket.emit('error', 'Mesaj çok uzun');
                return;
            }
            
            const messageData = {
                username: user.username,
                message: cleanMessage,
                timestamp: new Date()
            };
            
            // Mesaj geçmişine ekle
            messageHistory.push(messageData);
            
            // Mesaj geçmişi boyutunu kontrol et
            if (messageHistory.length > MAX_MESSAGE_HISTORY) {
                messageHistory.shift(); // En eski mesajı sil
            }
            
            console.log(`💬 ${user.username}: ${cleanMessage}`);
            
            // Tüm kullanıcılara mesajı gönder
            io.emit('chat-message', messageData);
            
        } catch (error) {
            console.error('Chat message error:', error);
            socket.emit('error', 'Mesaj gönderiminde hata oluştu');
        }
    });
    
    // Kullanıcı ayrılma
    socket.on('user-leave', (username) => {
        try {
            const user = connectedUsers.get(socket.id);
            if (user) {
                console.log(`👋 ${user.username} chat'ten ayrıldı`);
                
                // Diğer kullanıcılara bildir
                socket.broadcast.emit('user-left', user.username);
                
                // Kullanıcıyı listeden çıkar
                connectedUsers.delete(socket.id);
                
                // Kullanıcı sayısını güncelle
                updateUserCount();
            }
        } catch (error) {
            console.error('User leave error:', error);
        }
    });
    
    // Bağlantı kesilme
    socket.on('disconnect', (reason) => {
        try {
            const user = connectedUsers.get(socket.id);
            
            if (user) {
                console.log(`❌ ${user.username} bağlantısı kesildi: ${reason}`);
                
                // Diğer kullanıcılara bildir
                socket.broadcast.emit('user-left', user.username);
                
                // Kullanıcıyı listeden çıkar
                connectedUsers.delete(socket.id);
                
                // Kullanıcı sayısını güncelle
                updateUserCount();
            }
        } catch (error) {
            console.error('Disconnect error:', error);
        }
    });
    
    // Ping-pong için
    socket.on('ping', () => {
        socket.emit('pong');
    });
});

// Kullanıcı sayısını güncelleme fonksiyonu
function updateUserCount() {
    const userCount = connectedUsers.size;
    io.emit('user-count', userCount);
    console.log(`👥 Online kullanıcı sayısı: ${userCount}`);
}

// Server'ı başlat
server.listen(PORT, () => {
    console.log(`🚀 Chat server ${PORT} portunda çalışıyor`);
    console.log(`📱 http://localhost:${PORT} adresinden erişebilirsiniz`);
    console.log(`🔗 Socket.io CORS ayarları aktif`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM sinyali alındı, server kapatılıyor...');
    server.close(() => {
        console.log('Server kapatıldı');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('SIGINT sinyali alındı, server kapatılıyor...');
    server.close(() => {
        console.log('Server kapatıldı');
        process.exit(0);
    });
});
