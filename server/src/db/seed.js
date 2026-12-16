import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, closeDb } from './database.js';
import { initializeSchema } from './schema.js';
import { hashPassword } from '../utils/password.js';

const DEMO_USERS = [
  {
    name: 'Aarav Sharma',
    phone: '+91-9876543210',
    email: 'patient@medcare.demo',
    password: 'Patient@123',
    role: 'patient',
    profile: {
      full_name: 'Aarav Sharma',
      age: 32,
      relation: 'Self',
      address: '42 MG Road, Indiranagar, Bengaluru 560038',
    },
  },
  {
    name: 'Dr. Priya Nair',
    phone: '+91-9811122233',
    email: 'pharmacist@medcare.demo',
    password: 'Pharmacist@123',
    role: 'pharmacist',
    profile: null,
  },
];

const MEDICINES = [
  {
    name: 'Augmentin 625',
    generic_salt: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
    manufacturer: 'GlaxoSmithKline Pharmaceuticals',
    pack_size: 'Strip of 10 Tablets',
    category: 'Antibiotics',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Store below 25°C',
    mrp: 201.7,
    selling_price: 178.0,
    image_url: '/images/medicines/augmentin-625.jpg',
    batches: [
      { batch_number: 'AUG-2604A', expiry_date: '2027-09-30', stock_qty: 40 },
      { batch_number: 'AUG-2609B', expiry_date: '2028-03-31', stock_qty: 65 },
    ],
  },
  {
    name: 'Moxikind-CV 625',
    generic_salt: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
    manufacturer: 'Mankind Pharma',
    pack_size: 'Strip of 10 Tablets',
    category: 'Antibiotics',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Store below 25°C',
    mrp: 185.0,
    selling_price: 148.0,
    image_url: '/images/medicines/moxikind-cv-625.jpg',
    batches: [
      { batch_number: 'MOX-2611A', expiry_date: '2027-11-30', stock_qty: 85 },
      { batch_number: 'MOX-2701B', expiry_date: '2028-05-31', stock_qty: 50 },
    ],
  },
  {
    name: 'Azithral 500',
    generic_salt: 'Azithromycin (500mg)',
    manufacturer: 'Alembic Pharmaceuticals',
    pack_size: 'Strip of 5 Tablets',
    category: 'Antibiotics',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Cool & dry place',
    mrp: 131.9,
    selling_price: 112.0,
    image_url: '/images/medicines/azithral-500.jpg',
    batches: [{ batch_number: 'AZI-2607A', expiry_date: '2027-12-31', stock_qty: 70 }],
  },
  {
    name: 'Dolo 650',
    generic_salt: 'Paracetamol (650mg)',
    manufacturer: 'Micro Labs Ltd',
    pack_size: 'Strip of 15 Tablets',
    category: 'Pain & Fever',
    rx_required: 0,
    dosage_tag: 'Tablet',
    storage_tag: 'Room temperature',
    mrp: 33.6,
    selling_price: 29.0,
    image_url: '/images/medicines/dolo-650.jpg',
    batches: [
      { batch_number: 'DOL-2605A', expiry_date: '2028-01-31', stock_qty: 180 },
      { batch_number: 'DOL-2610B', expiry_date: '2028-07-31', stock_qty: 220 },
    ],
  },
  {
    name: 'Crocin 650 Advance',
    generic_salt: 'Paracetamol (650mg)',
    manufacturer: 'Haleon (GSK Consumer)',
    pack_size: 'Strip of 15 Tablets',
    category: 'Pain & Fever',
    rx_required: 0,
    dosage_tag: 'Tablet',
    storage_tag: 'Room temperature',
    mrp: 34.5,
    selling_price: 31.0,
    image_url: '/images/medicines/crocin-650-advance.jpg',
    batches: [{ batch_number: 'CRO-2608A', expiry_date: '2028-04-30', stock_qty: 140 }],
  },
  {
    name: 'Combiflam',
    generic_salt: 'Ibuprofen (400mg) + Paracetamol (325mg)',
    manufacturer: 'Sanofi India',
    pack_size: 'Strip of 20 Tablets',
    category: 'Pain & Fever',
    rx_required: 0,
    dosage_tag: 'Tablet',
    storage_tag: 'Room temperature',
    mrp: 48.2,
    selling_price: 42.0,
    image_url: '/images/medicines/combiflam.jpg',
    batches: [{ batch_number: 'CMB-2606A', expiry_date: '2027-10-31', stock_qty: 95 }],
  },
  {
    name: 'Pan-D',
    generic_salt: 'Pantoprazole (40mg) + Domperidone (30mg SR)',
    manufacturer: 'Alkem Laboratories',
    pack_size: 'Strip of 15 Capsules',
    category: 'Gastrointestinal',
    rx_required: 1,
    dosage_tag: 'Capsule',
    storage_tag: 'Store below 25°C',
    mrp: 210.0,
    selling_price: 179.0,
    image_url: '/images/medicines/pan-d.jpg',
    batches: [
      { batch_number: 'PND-2603A', expiry_date: '2027-08-31', stock_qty: 60 },
      { batch_number: 'PND-2612B', expiry_date: '2028-06-30', stock_qty: 90 },
    ],
  },
  {
    name: 'Pantocid-D SR',
    generic_salt: 'Pantoprazole (40mg) + Domperidone (30mg SR)',
    manufacturer: 'Sun Pharmaceutical Industries',
    pack_size: 'Strip of 15 Capsules',
    category: 'Gastrointestinal',
    rx_required: 1,
    dosage_tag: 'Capsule',
    storage_tag: 'Store below 25°C',
    mrp: 198.0,
    selling_price: 165.0,
    image_url: '/images/medicines/pantocid-d-sr.jpg',
    batches: [{ batch_number: 'PTD-2609A', expiry_date: '2028-02-29', stock_qty: 110 }],
  },
  {
    name: 'Digene Gel Mint',
    generic_salt: 'Magnesium Hydroxide + Simethicone + Alginic Acid',
    manufacturer: 'Abbott India',
    pack_size: 'Bottle of 200ml',
    category: 'Gastrointestinal',
    rx_required: 0,
    dosage_tag: 'Syrup',
    storage_tag: 'Do not freeze',
    mrp: 168.0,
    selling_price: 149.0,
    image_url: '/images/medicines/digene-gel-mint.jpg',
    batches: [{ batch_number: 'DIG-2607A', expiry_date: '2027-11-30', stock_qty: 55 }],
  },
  {
    name: 'Atorva 10',
    generic_salt: 'Atorvastatin (10mg)',
    manufacturer: 'Zydus Lifesciences',
    pack_size: 'Strip of 15 Tablets',
    category: 'Cardiac & Cholesterol',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Store below 25°C',
    mrp: 98.0,
    selling_price: 82.0,
    image_url: '/images/medicines/atorva-10.jpg',
    batches: [{ batch_number: 'ATO-2608A', expiry_date: '2028-03-31', stock_qty: 130 }],
  },
  {
    name: 'Storvas 10',
    generic_salt: 'Atorvastatin (10mg)',
    manufacturer: 'Sun Pharmaceutical Industries',
    pack_size: 'Strip of 15 Tablets',
    category: 'Cardiac & Cholesterol',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Store below 25°C',
    mrp: 114.0,
    selling_price: 96.0,
    image_url: '/images/medicines/storvas-10.jpg',
    batches: [{ batch_number: 'STV-2610A', expiry_date: '2028-05-31', stock_qty: 80 }],
  },
  {
    name: 'Glycomet-GP 1',
    generic_salt: 'Glimepiride (1mg) + Metformin (500mg SR)',
    manufacturer: 'USV Pvt Ltd',
    pack_size: 'Strip of 15 Tablets',
    category: 'Diabetes Care',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Cool & dry place',
    mrp: 146.0,
    selling_price: 124.0,
    image_url: '/images/medicines/glycomet-gp-1.jpg',
    batches: [
      { batch_number: 'GLY-2606A', expiry_date: '2027-12-31', stock_qty: 75 },
      { batch_number: 'GLY-2701B', expiry_date: '2028-08-31', stock_qty: 100 },
    ],
  },
  {
    name: 'Montair LC',
    generic_salt: 'Montelukast (10mg) + Levocetirizine (5mg)',
    manufacturer: 'Cipla Ltd',
    pack_size: 'Strip of 15 Tablets',
    category: 'Allergy & Respiratory',
    rx_required: 1,
    dosage_tag: 'Tablet',
    storage_tag: 'Store below 30°C',
    mrp: 245.0,
    selling_price: 208.0,
    image_url: '/images/medicines/montair-lc.jpg',
    batches: [{ batch_number: 'MNT-2609A', expiry_date: '2028-01-31', stock_qty: 90 }],
  },
  {
    name: 'Allegra 120',
    generic_salt: 'Fexofenadine (120mg)',
    manufacturer: 'Sanofi India',
    pack_size: 'Strip of 10 Tablets',
    category: 'Allergy & Respiratory',
    rx_required: 0,
    dosage_tag: 'Tablet',
    storage_tag: 'Room temperature',
    mrp: 218.0,
    selling_price: 189.0,
    image_url: '/images/medicines/allegra-120.jpg',
    batches: [{ batch_number: 'ALG-2611A', expiry_date: '2028-04-30', stock_qty: 65 }],
  },
  {
    name: 'Shelcal 500',
    generic_salt: 'Elemental Calcium (500mg) + Vitamin D3 (250 IU)',
    manufacturer: 'Torrent Pharmaceuticals',
    pack_size: 'Strip of 15 Tablets',
    category: 'Vitamins & Supplements',
    rx_required: 0,
    dosage_tag: 'Tablet',
    storage_tag: 'Cool & dry place',
    mrp: 144.0,
    selling_price: 122.0,
    image_url: '/images/medicines/shelcal-500.jpg',
    batches: [{ batch_number: 'SHL-2610A', expiry_date: '2028-06-30', stock_qty: 150 }],
  },
  // Medical Equipment & Devices (rx_required: 0)
  {
    name: 'Omron Automatic Upper Arm BP Monitor',
    generic_salt: 'Digital Blood Pressure Monitor (Oscillometric Cuff)',
    manufacturer: 'Omron Healthcare India',
    pack_size: '1 Monitor + Wide Cuff + Batteries',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Store in dry case',
    mrp: 2990.0,
    selling_price: 2499.0,
    image_url: '/images/medicines/omron-bp-monitor.svg',
    batches: [{ batch_number: 'OMR-2608A', expiry_date: '2030-12-31', stock_qty: 28 }],
  },
  {
    name: 'Dr. Trust Fingertip Pulse Oximeter',
    generic_salt: 'SpO2 & Pulse Rate OLED Monitor',
    manufacturer: 'Dr. Trust Healthcare',
    pack_size: '1 Unit + Lanyard + Batteries',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Keep away from moisture',
    mrp: 1750.0,
    selling_price: 1299.0,
    image_url: '/images/medicines/pulse-oximeter.svg',
    batches: [{ batch_number: 'DRT-2609A', expiry_date: '2030-06-30', stock_qty: 42 }],
  },
  {
    name: 'Accu-Chek Active Blood Glucose Glucometer Kit',
    generic_salt: 'Blood Glucose Meter + 10 Test Strips & Lancets',
    manufacturer: 'Roche Diabetes Care',
    pack_size: 'Meter + 10 Strips + Softclix Lancing Device',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Store at room temperature',
    mrp: 1599.0,
    selling_price: 1249.0,
    image_url: '/images/medicines/glucometer-kit.svg',
    batches: [{ batch_number: 'ACC-2607A', expiry_date: '2028-09-30', stock_qty: 35 }],
  },
  {
    name: 'Accu-Chek Active Blood Glucose Test Strips',
    generic_salt: 'Capillary Blood Glucose Reagent Strips',
    manufacturer: 'Roche Diabetes Care',
    pack_size: 'Pack of 50 Test Strips',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Test Strips',
    storage_tag: 'Close vial cap tightly',
    mrp: 1075.0,
    selling_price: 920.0,
    image_url: '/images/medicines/glucose-test-strips.svg',
    batches: [{ batch_number: 'ACS-2610A', expiry_date: '2028-04-30', stock_qty: 75 }],
  },
  {
    name: 'Piston Compressor Nebulizer Machine',
    generic_salt: 'Aerosol Respiratory Nebulizer + Adult & Pediatric Masks',
    manufacturer: 'Philips / MedCare Clinical',
    pack_size: 'Compressor + Chamber + Tubing + 2 Masks',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Store in clean dry box',
    mrp: 2450.0,
    selling_price: 1949.0,
    image_url: '/images/medicines/nebulizer-machine.svg',
    batches: [{ batch_number: 'NEB-2606A', expiry_date: '2030-12-31', stock_qty: 22 }],
  },
  {
    name: 'Non-Contact Digital Infrared Thermometer',
    generic_salt: 'Forehead Infrared Fever Thermometer',
    manufacturer: 'BPL Medical Technologies',
    pack_size: '1 Infrared Unit + AAA Batteries',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Protect lens from dust',
    mrp: 1650.0,
    selling_price: 1199.0,
    image_url: '/images/medicines/infrared-thermometer.svg',
    batches: [{ batch_number: 'BPL-2611A', expiry_date: '2030-03-31', stock_qty: 30 }],
  },
  {
    name: 'Digital Clinical Flexible-Tip Thermometer',
    generic_salt: 'Waterproof Oral & Underarm Digital Thermometer',
    manufacturer: 'Dr. Morepen',
    pack_size: '1 Flexible-Tip Unit + Hard Case',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Sanitize tip after use',
    mrp: 299.0,
    selling_price: 235.0,
    image_url: '/images/medicines/clinical-thermometer.svg',
    batches: [{ batch_number: 'MOR-2609A', expiry_date: '2029-12-31', stock_qty: 95 }],
  },
  {
    name: 'Hot & Cold Gel Therapy Pack & Electric Heating Pad',
    generic_salt: 'Dual-Use Thermal Compress & Orthopaedic Heating Pad',
    manufacturer: 'Flamingo Healthcare',
    pack_size: '1 Electric Pad + 1 Reusable Gel Pack',
    category: 'Medical Equipment & Devices',
    rx_required: 0,
    dosage_tag: 'Medical Device',
    storage_tag: 'Store flat in dry place',
    mrp: 1190.0,
    selling_price: 945.0,
    image_url: '/images/medicines/heating-gel-pad.svg',
    batches: [{ batch_number: 'FLM-2608A', expiry_date: '2029-08-31', stock_qty: 38 }],
  },
  // First Aid & Surgical (rx_required: 0)
  {
    name: 'Complete Home & Travel First Aid Kit',
    generic_salt: 'Antiseptic, Sterile Bandages, Gauze & Medical Scissors',
    manufacturer: 'MedCare Essentials',
    pack_size: '38-Piece Emergency Kit Box',
    category: 'First Aid & Surgical',
    rx_required: 0,
    dosage_tag: 'First Aid Kit',
    storage_tag: 'Cool & dry place',
    mrp: 699.0,
    selling_price: 549.0,
    image_url: '/images/medicines/first-aid-kit.svg',
    batches: [{ batch_number: 'FAK-2607A', expiry_date: '2028-11-30', stock_qty: 52 }],
  },
  {
    name: 'Sterile Absorbent Cotton Roll & Crepe Bandage Set',
    generic_salt: '100% Pure Cotton Wool + Elastic Compression Bandage',
    manufacturer: 'Johnson & Johnson / SurgiCare',
    pack_size: '200g Cotton Roll + 10cm × 4m Crepe Bandage',
    category: 'First Aid & Surgical',
    rx_required: 0,
    dosage_tag: 'Surgical Dressing',
    storage_tag: 'Keep sealed & dry',
    mrp: 240.0,
    selling_price: 195.0,
    image_url: '/images/medicines/cotton-crepe-bandage.svg',
    batches: [{ batch_number: 'SUR-2609A', expiry_date: '2029-05-31', stock_qty: 88 }],
  },
  {
    name: 'Waterproof Adhesive Bandage Strips',
    generic_salt: 'Breathable Sterile Wound Plasters (Box of 50)',
    manufacturer: '3M Nexcare / Hansaplast',
    pack_size: 'Box of 50 Assorted Strips',
    category: 'First Aid & Surgical',
    rx_required: 0,
    dosage_tag: 'Bandage',
    storage_tag: 'Room temperature',
    mrp: 165.0,
    selling_price: 138.0,
    image_url: '/images/medicines/waterproof-bandages.svg',
    batches: [{ batch_number: 'BND-2610A', expiry_date: '2029-01-31', stock_qty: 120 }],
  },
  {
    name: '3-Ply Surgical Face Masks & N95 Respirator Pack',
    generic_salt: 'Melt-Blown BFE 99% Surgical Masks + N95 Respirators',
    manufacturer: '3M / MedCare Protection',
    pack_size: '20 Surgical Masks + 5 N95 Respirators',
    category: 'First Aid & Surgical',
    rx_required: 0,
    dosage_tag: 'PPE Mask',
    storage_tag: 'Store in clean pouch',
    mrp: 450.0,
    selling_price: 349.0,
    image_url: '/images/medicines/surgical-n95-masks.svg',
    batches: [{ batch_number: 'MSK-2611A', expiry_date: '2029-07-31', stock_qty: 140 }],
  },
  {
    name: 'Povidone-Iodine Antiseptic Solution (100 ml)',
    generic_salt: 'Povidone-Iodine IP (5% w/v)',
    manufacturer: 'Win-Medicare (Betadine)',
    pack_size: 'Bottle of 100 ml',
    category: 'First Aid & Surgical',
    rx_required: 0,
    dosage_tag: 'Antiseptic Solution',
    storage_tag: 'Store below 25°C',
    mrp: 142.0,
    selling_price: 124.0,
    image_url: '/images/medicines/povidone-iodine-100ml.svg',
    batches: [{ batch_number: 'PVI-2608A', expiry_date: '2028-06-30', stock_qty: 90 }],
  },
  // Personal & Baby Care / Wellness (rx_required: 0)
  {
    name: 'Electrolyte ORS Hydration Powder Sachet Pack',
    generic_salt: 'WHO Formula Sodium Chloride + Potassium + Dextrose',
    manufacturer: 'FDC Limited (Electral)',
    pack_size: 'Pack of 10 Sachets (21.8g each)',
    category: 'Personal & Baby Care',
    rx_required: 0,
    dosage_tag: 'Oral Sachet',
    storage_tag: 'Cool & dry place',
    mrp: 220.0,
    selling_price: 185.0,
    image_url: '/images/medicines/ors-hydration-pack.svg',
    batches: [{ batch_number: 'ORS-2610A', expiry_date: '2028-08-31', stock_qty: 160 }],
  },
  {
    name: 'Orthopedic Knee Cap & Wrist Support Brace',
    generic_salt: '4-Way Stretch Neoprene Joint Compression Support',
    manufacturer: 'Tynor Orthotics',
    pack_size: '1 Pair Knee Cap + 1 Adjustable Wrist Wrap',
    category: 'Personal & Baby Care',
    rx_required: 0,
    dosage_tag: 'Ortho Support',
    storage_tag: 'Hand wash & air dry',
    mrp: 680.0,
    selling_price: 560.0,
    image_url: '/images/medicines/ortho-knee-wrist-brace.svg',
    batches: [{ batch_number: 'TYN-2607A', expiry_date: '2030-12-31', stock_qty: 46 }],
  },
  {
    name: 'Soft Nasal Aspirator & Digital Baby Care Kit',
    generic_salt: 'BPA-Free Silicone Nasal Aspirator + Gentle Care Kit',
    manufacturer: 'Mee Mee / Chicco Care',
    pack_size: '1 Soft Aspirator + Travel Case + Hygiene Tip',
    category: 'Personal & Baby Care',
    rx_required: 0,
    dosage_tag: 'Baby Care',
    storage_tag: 'Sterilize tip before use',
    mrp: 525.0,
    selling_price: 429.0,
    image_url: '/images/medicines/baby-care-kit.svg',
    batches: [{ batch_number: 'BBY-2609A', expiry_date: '2029-10-31', stock_qty: 44 }],
  },
];

/**
 * Seed initial users, patient profile, 31 pharmacy items (medicines + devices/surgical/care), and stock batches.
 * Idempotent: safe to run multiple times without creating duplicate records.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function seedDatabase(db) {
  initializeSchema(db);

  const upsertUser = db.prepare(`
    INSERT INTO users (name, phone, email, password_hash, role)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      name = excluded.name,
      phone = excluded.phone,
      role = excluded.role
    RETURNING id
  `);

  const findProfileByUserAndName = db.prepare(`
    SELECT id FROM patient_profiles WHERE user_id = ? AND full_name = ?
  `);

  const insertProfile = db.prepare(`
    INSERT INTO patient_profiles (user_id, full_name, age, relation, address)
    VALUES (?, ?, ?, ?, ?)
  `);

  const upsertMedicine = db.prepare(`
    INSERT INTO medicines (
      name, generic_salt, manufacturer, pack_size, category,
      rx_required, dosage_tag, storage_tag, mrp, selling_price, image_url
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      generic_salt = excluded.generic_salt,
      manufacturer = excluded.manufacturer,
      pack_size = excluded.pack_size,
      category = excluded.category,
      rx_required = excluded.rx_required,
      dosage_tag = excluded.dosage_tag,
      storage_tag = excluded.storage_tag,
      mrp = excluded.mrp,
      selling_price = excluded.selling_price,
      image_url = excluded.image_url
    RETURNING id
  `);

  const upsertBatch = db.prepare(`
    INSERT INTO batches (medicine_id, batch_number, expiry_date, stock_qty)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(medicine_id, batch_number) DO UPDATE SET
      expiry_date = excluded.expiry_date,
      stock_qty = excluded.stock_qty
  `);

  db.exec('BEGIN;');
  try {
    let userCount = 0;
    let profileCount = 0;
    let medicineCount = 0;
    let batchCount = 0;

    for (const user of DEMO_USERS) {
      const passwordHash = hashPassword(user.password);
      const { id: userId } = upsertUser.get(
        user.name,
        user.phone,
        user.email,
        passwordHash,
        user.role
      );
      userCount += 1;

      if (user.profile) {
        const existingProfile = findProfileByUserAndName.get(userId, user.profile.full_name);
        if (!existingProfile) {
          insertProfile.run(
            userId,
            user.profile.full_name,
            user.profile.age,
            user.profile.relation,
            user.profile.address
          );
        }
        profileCount += 1;
      }
    }

    for (const med of MEDICINES) {
      const { id: medicineId } = upsertMedicine.get(
        med.name,
        med.generic_salt,
        med.manufacturer,
        med.pack_size,
        med.category,
        med.rx_required,
        med.dosage_tag,
        med.storage_tag,
        med.mrp,
        med.selling_price,
        med.image_url || null
      );
      medicineCount += 1;

      for (const batch of med.batches) {
        upsertBatch.run(medicineId, batch.batch_number, batch.expiry_date, batch.stock_qty);
        batchCount += 1;
      }
    }

    const demoPatient = db
      .prepare('SELECT id, name, phone FROM users WHERE email = ?')
      .get('patient@medcare.demo');

    if (demoPatient) {
      const addressCount = db
        .prepare('SELECT COUNT(*) AS count FROM saved_addresses WHERE user_id = ?')
        .get(demoPatient.id).count;

      if (addressCount === 0) {
        const insertAddress = db.prepare(`
          INSERT INTO saved_addresses (
            user_id, label, recipient_name, phone, address_line, city, pincode, is_default
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        insertAddress.run(
          demoPatient.id,
          'Home',
          'Aarav Sharma',
          '+91-9876543210',
          '42 MG Road, Indiranagar, Near Metro Pillar 64',
          'Bengaluru',
          '560038',
          1
        );
        insertAddress.run(
          demoPatient.id,
          'Office',
          'Aarav Sharma',
          '+91-9876543210',
          'Tower B, 5th Floor, Embassy Tech Village, Outer Ring Road',
          'Bengaluru',
          '560103',
          0
        );
      }

      const rxCount = db
        .prepare('SELECT COUNT(*) AS count FROM prescriptions WHERE user_id = ?')
        .get(demoPatient.id).count;

      let approvedRxId = null;
      let pendingRxId = null;
      if (rxCount === 0) {
        const insertRx = db.prepare(`
          INSERT INTO prescriptions (user_id, file_url, notes, status)
          VALUES (?, ?, ?, ?)
          RETURNING id
        `);
        approvedRxId = insertRx.get(
          demoPatient.id,
          '/uploads/sample-rx-dr-mehta.svg',
          'Dr. R. Mehta (General Physician) — Augmentin 625 BD for 5 days, Pan-D OD before breakfast',
          'approved'
        ).id;
        pendingRxId = insertRx.get(
          demoPatient.id,
          '/uploads/sample-rx-cardiac.svg',
          'Dr. S. Kulkarni (Cardiology) — Atorva 10 HS + Augmentin 625 BD; generic substitute OK',
          'pending'
        ).id;
      } else {
        db.prepare("UPDATE prescriptions SET file_url = '/uploads/sample-rx-dr-mehta.svg' WHERE file_url = '/sample-rx-dr-mehta.pdf'").run();
        db.prepare("UPDATE prescriptions SET file_url = '/uploads/sample-rx-cardiac.svg' WHERE file_url = '/sample-rx-cardiac-followup.pdf'").run();
        approvedRxId =
          db
            .prepare('SELECT id FROM prescriptions WHERE user_id = ? ORDER BY id ASC LIMIT 1')
            .get(demoPatient.id)?.id || null;
        pendingRxId =
          db
            .prepare('SELECT id FROM prescriptions WHERE user_id = ? ORDER BY id ASC LIMIT 1 OFFSET 1')
            .get(demoPatient.id)?.id || approvedRxId;
      }

      const orderCount = db
        .prepare('SELECT COUNT(*) AS count FROM orders WHERE user_id = ?')
        .get(demoPatient.id).count;

      if (orderCount === 0) {
        const insertOrder = db.prepare(`
          INSERT INTO orders (
            user_id, prescription_id, items_json, delivery_type, address, total_amount, status, clarification_note, stock_deducted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const order1Items = [
          {
            medicine_id: 1,
            name: 'Augmentin 625',
            generic_salt: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
            pack_size: 'Strip of 10 Tablets',
            batch_number: 'AUG-2604A',
            expiry_date: '2027-09-30',
            hsn_code: '300420',
            qty: 1,
            mrp: 201.7,
            unit_price: 178.0,
            rx_required: true,
          },
          {
            medicine_id: 7,
            name: 'Pan-D',
            generic_salt: 'Pantoprazole (40mg) + Domperidone (30mg SR)',
            pack_size: 'Strip of 15 Capsules',
            batch_number: 'PND-2603A',
            expiry_date: '2027-08-31',
            hsn_code: '300490',
            qty: 1,
            mrp: 210.0,
            unit_price: 179.0,
            rx_required: true,
          },
          {
            medicine_id: 4,
            name: 'Dolo 650',
            generic_salt: 'Paracetamol (650mg)',
            pack_size: 'Strip of 15 Tablets',
            batch_number: 'DOL-2605A',
            expiry_date: '2028-01-31',
            hsn_code: '300490',
            qty: 2,
            mrp: 33.6,
            unit_price: 29.0,
            rx_required: false,
          },
        ];

        insertOrder.run(
          demoPatient.id,
          approvedRxId,
          JSON.stringify(order1Items),
          'delivery',
          '42 MG Road, Indiranagar, Near Metro Pillar 64, Bengaluru - 560038',
          415.0,
          'delivered',
          null,
          1
        );

        const order2Items = [
          {
            medicine_id: 15,
            name: 'Shelcal 500',
            generic_salt: 'Elemental Calcium (500mg) + Vitamin D3 (250 IU)',
            pack_size: 'Strip of 15 Tablets',
            batch_number: 'SHL-2610A',
            expiry_date: '2028-06-30',
            hsn_code: '300450',
            qty: 2,
            mrp: 144.0,
            unit_price: 122.0,
            rx_required: false,
          },
        ];

        insertOrder.run(
          demoPatient.id,
          null,
          JSON.stringify(order2Items),
          'pickup',
          'MedCare Pharmacy Store — Indiranagar 100ft Road',
          244.0,
          'packed',
          null,
          1
        );

        const order3Items = [
          {
            medicine_id: 10,
            name: 'Atorva 10',
            generic_salt: 'Atorvastatin (10mg)',
            pack_size: 'Strip of 15 Tablets',
            batch_number: 'ATO-2608A',
            expiry_date: '2028-03-31',
            hsn_code: '300490',
            qty: 1,
            mrp: 98.0,
            unit_price: 82.0,
            rx_required: true,
          },
          {
            medicine_id: 1,
            name: 'Augmentin 625',
            generic_salt: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
            pack_size: 'Strip of 10 Tablets',
            batch_number: 'AUG-2604A',
            expiry_date: '2027-09-30',
            hsn_code: '300420',
            qty: 1,
            mrp: 201.7,
            unit_price: 178.0,
            rx_required: true,
          },
        ];

        insertOrder.run(
          demoPatient.id,
          pendingRxId,
          JSON.stringify(order3Items),
          'delivery',
          '42 MG Road, Indiranagar, Near Metro Pillar 64, Bengaluru - 560038',
          260.0,
          'awaiting_rx_review',
          null,
          0
        );

        const order4Items = [
          {
            medicine_id: 7,
            name: 'Pan-D',
            generic_salt: 'Pantoprazole (40mg) + Domperidone (30mg SR)',
            pack_size: 'Strip of 15 Capsules',
            batch_number: 'PND-2603A',
            expiry_date: '2027-08-31',
            hsn_code: '300490',
            qty: 1,
            mrp: 210.0,
            unit_price: 179.0,
            rx_required: true,
          },
        ];

        insertOrder.run(
          demoPatient.id,
          pendingRxId,
          JSON.stringify(order4Items),
          'delivery',
          '42 MG Road, Indiranagar, Near Metro Pillar 64, Bengaluru - 560038',
          179.0,
          'clarification_needed',
          'Please confirm whether Pan-D should be taken for 15 days or 30 days (dosage duration is cropped on the uploaded image).',
          0
        );
      } else if (orderCount <= 2) {
        const insertOrder = db.prepare(`
          INSERT INTO orders (
            user_id, prescription_id, items_json, delivery_type, address, total_amount, status, clarification_note, stock_deducted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        insertOrder.run(
          demoPatient.id,
          pendingRxId,
          JSON.stringify([
            {
              medicine_id: 10,
              name: 'Atorva 10',
              generic_salt: 'Atorvastatin (10mg)',
              pack_size: 'Strip of 15 Tablets',
              batch_number: 'ATO-2608A',
              expiry_date: '2028-03-31',
              hsn_code: '300490',
              qty: 1,
              mrp: 98.0,
              unit_price: 82.0,
              rx_required: true,
            },
            {
              medicine_id: 1,
              name: 'Augmentin 625',
              generic_salt: 'Amoxycillin (500mg) + Clavulanic Acid (125mg)',
              pack_size: 'Strip of 10 Tablets',
              batch_number: 'AUG-2604A',
              expiry_date: '2027-09-30',
              hsn_code: '300420',
              qty: 1,
              mrp: 201.7,
              unit_price: 178.0,
              rx_required: true,
            },
          ]),
          'delivery',
          '42 MG Road, Indiranagar, Near Metro Pillar 64, Bengaluru - 560038',
          260.0,
          'awaiting_rx_review',
          null,
          0
        );
      }
    }

    db.exec('COMMIT;');
    return { userCount, profileCount, medicineCount, batchCount };
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  try {
    const db = getDb();
    const summary = seedDatabase(db);
    console.log(
      `Seeded MedCare database: ${summary.userCount} users, ${summary.profileCount} patient profiles, ${summary.medicineCount} medicines, ${summary.batchCount} stock batches.`
    );
  } finally {
    closeDb();
  }
}
