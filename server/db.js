import mongoose from 'mongoose';

let memory = null;

export async function connectDb() {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memory = await MongoMemoryServer.create({ instance: { dbName: 'feky' } });
    uri = memory.getUri('feky');
    console.log('[db] no MONGODB_URI set: using an in-process MongoDB that reseeds on restart');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 20000 });
  console.log('[db] connected');
}

export async function stopDb() {
  await mongoose.disconnect();
  if (memory) await memory.stop();
}
