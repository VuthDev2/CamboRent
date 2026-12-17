require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const redisConfig = require('./config/redis');
const { connectRedis } = redisConfig;

const PORT = process.env.PORT || 5000;

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.error(err.name, err.message);
  process.exit(1);
});

let server;

connectDB().then(async () => {
  // Redis is optional — app starts even without it
  await connectRedis();

  const app = require('./app');
  const { Server } = require('socket.io');
  const startCronJobs = require('./utils/cronJobs');
  
  // Start the background cron jobs
  startCronJobs();
  
  server = app.listen(PORT, () => {
    console.log(`🚀 Cambo Rent API running on http://localhost:${PORT}`);
    console.log(`📄 Environment: ${process.env.NODE_ENV}`);
  });

  const allowedOrigins = [
    'http://localhost:4200',
    'http://localhost:4000',
    ...(process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(',').map((u) => u.trim())
      : []),
  ];
  const io = new Server(server, {
    cors: {
      origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS: Origin "${origin}" is not allowed.`));
        }
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      credentials: true
    }
  });


  const { createAdapter } = require('@socket.io/redis-adapter');
  if (redisConfig.isRedisAvailable()) {
    io.adapter(createAdapter(redisConfig.getPubClient(), redisConfig.getSubClient()));
    console.log('🔗 Socket.io Redis Adapter configured');
  }

  app.set('io', io);

  io.on('connection', (socket) => {
    console.log(`🔌 Client connected to Socket: ${socket.id}`);

    // Join a specific room (user ID, store ID, or "admin")
    socket.on('join_chat', (room) => {
      socket.join(room);
      console.log(`Socket ${socket.id} joined room ${room}`);
    });

    // Handle incoming chat messages
    socket.on('send_message', (data) => {
      // data: { message: MessageObject, receiverId: String }
      // In a multi-vendor marketplace, receiverId can be a storeId (if customer is messaging a store)
      // or a userId (if store is replying to a customer).
      const { message, receiverId } = data;
      
      // Emit to the receiver (Store Owner or Customer)
      io.to(receiverId).emit('receive_message', message);
      
      // Emit back to the sender's room in case they have multiple tabs open
      io.to(message.senderId).emit('receive_message', message);
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Client disconnected from Socket: ${socket.id}`);
    });
  });

  const gracefulShutdown = async () => {
    console.log('Shutdown signal received. Shutting down gracefully...');
    server.close(async () => {
      console.log('💥 HTTP server closed.');
      if (mongoose.connection.readyState === 1) {
        await mongoose.connection.close(false);
        console.log('MongoDB connection closed.');
      }
      if (redisConfig.redisClient.isOpen) {
        await redisConfig.redisClient.quit();
        console.log('Redis connection closed.');
      }
      process.exit(0);
    });
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}).catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! 💥 Shutting down...');
  console.error(err.name, err.message);
  if (server) {
    server.close(() => process.exit(1));
  } else {
    process.exit(1);
  }
});
