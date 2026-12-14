import mongoose from 'mongoose';

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[db] MONGODB_URI is not set. This app needs a MongoDB database; set MONGODB_URI in the environment.');
    process.exit(1);
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 20000 });
  console.log('[db] connected');
}

export async function stopDb() {
  await mongoose.disconnect();
}
