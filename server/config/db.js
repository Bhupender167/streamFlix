import mongoose from 'mongoose';

const connectDB = async () => {
  const primaryUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/streamflix';
  const fallbackUri = process.env.MONGODB_FALLBACK_URI || 'mongodb://127.0.0.1:27017/streamflix';

  try {
    const conn = await mongoose.connect(primaryUri, {
      serverSelectionTimeoutMS: 6000,
    });
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  } catch (error) {
    console.error('Primary MongoDB connection failed:', error.message);
    if (fallbackUri && fallbackUri !== primaryUri) {
      try {
        console.warn('Attempting fallback MongoDB connection...');
        const fallbackConn = await mongoose.connect(fallbackUri, {
          serverSelectionTimeoutMS: 5000,
        });
        console.log(
          `MongoDB connected (fallback): ${fallbackConn.connection.host}/${fallbackConn.connection.name}`
        );
        return;
      } catch (fallbackErr) {
        console.error('Fallback MongoDB connection failed:', fallbackErr.message);
      }
    }
    process.exit(1);
  }
};

export default connectDB;
