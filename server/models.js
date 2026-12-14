import mongoose from 'mongoose';
const { Schema } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['owner', 'engineer'], required: true, index: true },
  phone: { type: String, default: '' },
  title: { type: String, default: '' },
  specialty: { type: String, default: '' },
  bio: { type: String, default: '' },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const cropSchema = new Schema({
  name: { type: String, default: '' },
  areaFeddan: { type: Number, default: 0 },
  plantingDate: Date,
  expectedHarvestDate: Date,
  status: { type: String, enum: ['growing', 'flowering', 'harvest', 'done'], default: 'growing' }
}, { _id: false });

const farmSchema = new Schema({
  name: { type: String, required: true, trim: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  engineers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  governorate: { type: String, default: '' },
  areaFeddan: { type: Number, default: 0 },
  soilType: { type: String, default: '' },
  waterSource: { type: String, default: '' },
  establishedYear: { type: Number },
  description: { type: String, default: '' },
  produce: { type: String, default: '' },
  crops: { type: [cropSchema], default: [] },
  notes: { type: String, default: '' }
}, { timestamps: true });

const pesticideSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  productName: { type: String, required: true },
  activeIngredient: { type: String, default: '' },
  targetPest: { type: String, default: '' },
  doseAmount: { type: Number, default: 0 },
  doseUnit: { type: String, default: 'لتر/فدان' },
  areaFeddan: { type: Number, default: 0 },
  safetyPeriodDays: { type: Number, default: 0 },
  applicationDate: { type: Date, required: true, index: true },
  harvestDate: Date,
  cost: { type: Number, default: 0 },
  notes: { type: String, default: '' },
  engineer: { type: Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const warehouseSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  name: { type: String, required: true },
  category: { type: String, enum: ['tool', 'material', 'fertilizer', 'seed', 'pesticide', 'other'], default: 'tool' },
  quantity: { type: Number, default: 0 },
  unit: { type: String, default: 'قطعة' },
  minQuantity: { type: Number, default: 0 },
  unitPrice: { type: Number, default: 0 },
  supplier: { type: String, default: '' },
  notes: { type: String, default: '' },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const expenseSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  date: { type: Date, required: true, index: true },
  category: { type: String, enum: ['labor', 'seeds', 'fertilizer', 'pesticide', 'equipment', 'irrigation', 'transport', 'other'], default: 'other' },
  description: { type: String, required: true },
  amount: { type: Number, required: true, default: 0 },
  paidTo: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const revenueSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  date: { type: Date, required: true, index: true },
  crop: { type: String, required: true },
  quantity: { type: Number, default: 0 },
  unit: { type: String, default: 'طن' },
  unitPrice: { type: Number, default: 0 },
  amount: { type: Number, required: true, default: 0 },
  buyer: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const visitSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  engineer: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  date: { type: Date, required: true, index: true },
  purpose: { type: String, default: '' },
  observations: { type: String, default: '' },
  actions: { type: String, default: '' },
  recommendations: { type: String, default: '' },
  durationHours: { type: Number, default: 0 },
  nextVisitDate: Date,
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const activitySchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', index: true },
  actor: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  actorName: String,
  actorRole: String,
  action: { type: String, enum: ['create', 'update', 'delete'], default: 'create' },
  entity: String,
  summary: String,
  at: { type: Date, default: Date.now, index: true }
});

const auditSchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User' },
  actorName: String,
  action: { type: String, required: true },
  detail: { type: String, default: '' },
  ip: { type: String, default: '' },
  ua: { type: String, default: '' },
  at: { type: Date, default: Date.now, index: true }
});

export const User = mongoose.model('User', userSchema);
export const Farm = mongoose.model('Farm', farmSchema);
export const Pesticide = mongoose.model('Pesticide', pesticideSchema);
export const WarehouseItem = mongoose.model('WarehouseItem', warehouseSchema);
export const Expense = mongoose.model('Expense', expenseSchema);
export const Revenue = mongoose.model('Revenue', revenueSchema);
export const Visit = mongoose.model('Visit', visitSchema);
export const Activity = mongoose.model('Activity', activitySchema);
export const Audit = mongoose.model('Audit', auditSchema);
