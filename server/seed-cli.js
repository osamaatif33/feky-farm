import 'dotenv/config';
import { connectDb, stopDb } from './db.js';
import { User } from './models.js';
import { seed } from './seed.js';

await connectDb();
if ((await User.countDocuments()) > 0) console.log('[seed] database already has users, skipping');
else await seed();
await stopDb();
