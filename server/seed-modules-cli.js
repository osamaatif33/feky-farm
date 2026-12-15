import 'dotenv/config';
import { connectDb, stopDb } from './db.js';
import { User, Farm, InventoryItem } from './models.js';
import { seedModules } from './seed-modules.js';

await connectDb();
const owner = await User.findOne({ role: 'owner' });
if (!owner) { console.log('no owner in database'); process.exit(0); }
const farms = await Farm.find({ owner: owner._id }).sort({ createdAt: 1 });
if (farms.length < 2) { console.log('need two farms'); process.exit(0); }
const mahmoud = await User.findOne({ email: 'mahmoud@agricore.app' });
const sara = await User.findOne({ email: 'sara@agricore.app' });
const existing = await InventoryItem.countDocuments({ farm: { $in: farms.map((f) => f._id) } });
if (existing > 0) { console.log('modules already seeded'); process.exit(0); }
await seedModules({ farm1: farms[0], farm2: farms[1], mahmoud, sara });
await stopDb();
