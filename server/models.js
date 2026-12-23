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
  active: { type: Boolean, default: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  tokenVersion: { type: Number, default: 0 },
  prefs: {
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
    lang: { type: String, enum: ['ar', 'en'], default: 'ar' }
  },
  avatar: { data: Buffer, mime: String, updatedAt: Date }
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

const photoSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  uploader: { type: Schema.Types.ObjectId, ref: 'User' },
  uploaderName: { type: String, default: '' },
  uploaderRole: { type: String, default: '' },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  date: { type: Date, default: Date.now, index: true },
  kind: { type: String, enum: ['gallery', 'movement', 'visit', 'expense', 'invoice', 'purchase'], default: 'gallery' },
  refId: { type: Schema.Types.ObjectId },
  mime: { type: String, default: 'image/jpeg' },
  size: { type: Number, default: 0 },
  width: { type: Number, default: 0 },
  height: { type: Number, default: 0 },
  data: { type: Buffer, required: true }
}, { timestamps: true });

const auditSchema = new Schema({
  actor: { type: Schema.Types.ObjectId, ref: 'User' },
  actorName: String,
  action: { type: String, required: true },
  detail: { type: String, default: '' },
  ip: { type: String, default: '' },
  ua: { type: String, default: '' },
  at: { type: Date, default: Date.now, index: true }
});


const inventoryItemSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  name: { type: String, required: true, trim: true },
  category: { type: String, enum: ['seed', 'fertilizer', 'pesticide', 'feed', 'part', 'other'], default: 'other' },
  unit: { type: String, default: 'كجم' },
  quantity: { type: Number, default: 0 },
  minQuantity: { type: Number, default: 0 },
  unitPrice: { type: Number, default: 0 },
  supplier: { type: String, default: '' },
  notes: { type: String, default: '' },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const stockMovementSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  item: { type: Schema.Types.ObjectId, ref: 'InventoryItem', required: true, index: true },
  type: { type: String, enum: ['in', 'out'], required: true },
  quantity: { type: Number, required: true },
  date: { type: Date, required: true, index: true },
  reason: { type: String, default: '' },
  engineer: { type: Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  note: { type: String, default: '' },
  purchase: { type: Schema.Types.ObjectId, ref: 'Purchase' }
}, { timestamps: true });

const purchaseSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  supplierName: { type: String, required: true },
  invoiceNo: { type: String, default: '' },
  date: { type: Date, required: true, index: true },
  items: [{
    itemId: { type: Schema.Types.ObjectId, ref: 'InventoryItem' },
    name: String,
    unit: String,
    quantity: Number,
    unitPrice: Number
  }],
  total: { type: Number, default: 0 },
  paid: { type: Boolean, default: false },
  notes: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const workerSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  name: { type: String, required: true, trim: true },
  phone: { type: String, default: '' },
  role: { type: String, default: 'عامل' },
  wageType: { type: String, enum: ['daily', 'monthly'], default: 'daily' },
  wageAmount: { type: Number, default: 0 },
  active: { type: Boolean, default: true }
}, { timestamps: true });

const attendanceSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  worker: { type: Schema.Types.ObjectId, ref: 'Worker', required: true, index: true },
  date: { type: Date, required: true, index: true },
  status: { type: String, enum: ['present', 'half', 'absent'], default: 'present' },
  note: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
attendanceSchema.index({ farm: 1, worker: 1, date: 1 }, { unique: true });

const payrollAdjSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  worker: { type: Schema.Types.ObjectId, ref: 'Worker', required: true, index: true },
  month: { type: String, required: true, index: true },
  type: { type: String, enum: ['advance', 'deduction', 'bonus'], default: 'advance' },
  amount: { type: Number, required: true },
  date: { type: Date, default: Date.now },
  note: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

const invoiceSchema = new Schema({
  farm: { type: Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
  customerName: { type: String, required: true },
  customerPhone: { type: String, default: '' },
  invoiceNo: { type: String, default: '' },
  date: { type: Date, required: true, index: true },
  items: [{ crop: String, quantity: Number, unit: String, unitPrice: Number }],
  total: { type: Number, default: 0 },
  status: { type: String, enum: ['paid', 'unpaid'], default: 'unpaid', index: true },
  paidAt: Date,
  notes: { type: String, default: '' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
export const Farm = mongoose.model('Farm', farmSchema);
export const Pesticide = mongoose.model('Pesticide', pesticideSchema);
export const WarehouseItem = mongoose.model('WarehouseItem', warehouseSchema);
export const Expense = mongoose.model('Expense', expenseSchema);
export const Revenue = mongoose.model('Revenue', revenueSchema);
export const Visit = mongoose.model('Visit', visitSchema);
export const Activity = mongoose.model('Activity', activitySchema);
export const Audit = mongoose.model('Audit', auditSchema);
export const InventoryItem = mongoose.model('InventoryItem', inventoryItemSchema);
export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
export const Purchase = mongoose.model('Purchase', purchaseSchema);
export const Worker = mongoose.model('Worker', workerSchema);
export const Attendance = mongoose.model('Attendance', attendanceSchema);
export const PayrollAdj = mongoose.model('PayrollAdj', payrollAdjSchema);
export const Invoice = mongoose.model('Invoice', invoiceSchema);
export const Photo = mongoose.model('Photo', photoSchema);

const messageSchema = new Schema({
  conversation: { type: String, required: true, index: true },
  from: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  to: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  fromName: { type: String, default: '' },
  fromRole: { type: String, default: '' },
  text: { type: String, default: '', trim: true, maxlength: 2000 },
  photo: {
    data: Buffer,
    mime: String,
    size: Number
  },
  readAt: { type: Date, default: null, index: true }
}, { timestamps: true });
messageSchema.index({ conversation: 1, createdAt: -1 });

const notificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, required: true, index: true },
  title: { type: String, default: '' },
  body: { type: String, default: '' },
  link: { type: String, default: '' },
  refId: { type: String, default: '' },
  farm: { type: Schema.Types.ObjectId, ref: 'Farm' },
  actorName: { type: String, default: '' },
  readAt: { type: Date, default: null, index: true }
}, { timestamps: true });
notificationSchema.index({ user: 1, createdAt: -1 });

export const Message = mongoose.model('Message', messageSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
