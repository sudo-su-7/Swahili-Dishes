'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const MenuItem = require('../src/models/MenuItem');
const User = require('../src/models/User');
const logger = require('../src/utils/logger');

const MENU_ITEMS = [
  {
    name: 'Coconut Prawn Curry',
    description: 'Plump Malindi prawns simmered in aromatic coconut milk with coastal spices and fresh coriander.',
    category: 'seafood',
    price: 850,
    spiceLevel: 'medium',
    dietaryTags: ['halal', 'gluten-free'],
    allergens: ['crustaceans'],
    preparationTime: 20,
    isFeatured: true,
    isChefSpecial: false,
    loyaltyPointsRate: 1,
    sortOrder: 1,
  },
  {
    name: 'Pilau ya Pwani',
    description: 'Fragrant coastal pilau with whole spices, tender beef and caramelised onions.',
    category: 'rice-dishes',
    price: 620,
    spiceLevel: 'mild',
    dietaryTags: ['halal'],
    preparationTime: 25,
    isFeatured: true,
    sortOrder: 2,
  },
  {
    name: 'Grilled Tuna Steak',
    description: 'Ocean-fresh tuna with tamarind glaze, mango salsa and coconut ugali.',
    category: 'seafood',
    price: 1100,
    spiceLevel: 'mild',
    dietaryTags: ['halal', 'gluten-free'],
    allergens: ['fish'],
    preparationTime: 18,
    isFeatured: true,
    sortOrder: 3,
  },
  {
    name: 'Mtuzi wa Samaki',
    description: 'Classic Swahili fish curry with tomato, coconut milk and fresh coriander.',
    category: 'stews',
    price: 750,
    spiceLevel: 'hot',
    dietaryTags: ['halal', 'gluten-free'],
    allergens: ['fish'],
    preparationTime: 22,
    isFeatured: true,
    sortOrder: 4,
  },
  {
    name: 'Nyama Choma Plate',
    description: 'Slow-roasted goat with kachumbari, sukuma wiki and stone-ground ugali.',
    category: 'nyama-choma',
    price: 950,
    spiceLevel: 'mild',
    dietaryTags: ['halal', 'gluten-free'],
    preparationTime: 30,
    isFeatured: true,
    sortOrder: 5,
  },
  {
    name: 'Halwa ya Zanzibar',
    description: 'Traditional Zanzibari halwa with rosewater, cardamom and crushed pistachios.',
    category: 'desserts',
    price: 280,
    spiceLevel: 'none',
    dietaryTags: ['vegetarian', 'halal'],
    allergens: ['nuts'],
    preparationTime: 5,
    isFeatured: true,
    sortOrder: 6,
  },
  {
    name: 'Samaki wa Kupaka',
    description: 'Whole grilled fish basted with coconut-tamarind sauce, served with coconut rice.',
    category: 'seafood',
    price: 1350,
    spiceLevel: 'medium',
    dietaryTags: ['halal', 'gluten-free'],
    allergens: ['fish'],
    preparationTime: 35,
    isFeatured: false,
    sortOrder: 7,
  },
  {
    name: 'Matoke ya Nazi',
    description: 'Green bananas stewed in rich coconut milk with spices — a coastal staple.',
    category: 'stews',
    price: 380,
    spiceLevel: 'mild',
    dietaryTags: ['vegan', 'halal', 'gluten-free'],
    preparationTime: 20,
    sortOrder: 8,
  },
  {
    name: 'Urojo (Zanzibar Mix)',
    description: 'The iconic Zanzibar street soup — mango, potatoes, bhajia, egg and tamarind.',
    category: 'snacks',
    price: 320,
    spiceLevel: 'medium',
    dietaryTags: ['vegetarian', 'halal'],
    preparationTime: 10,
    sortOrder: 9,
  },
  {
    name: 'Madafu (Fresh Coconut)',
    description: 'Young coconut served ice-cold, straight from the coast.',
    category: 'drinks',
    price: 150,
    spiceLevel: 'none',
    dietaryTags: ['vegan', 'halal', 'gluten-free'],
    preparationTime: 2,
    sortOrder: 10,
  },
  {
    name: 'Tamarind Prawns',
    description: 'Tiger prawns in a sticky tamarind, garlic and chilli sauce with steamed rice.',
    category: 'seafood',
    price: 1200,
    discountedPrice: 980,
    spiceLevel: 'hot',
    dietaryTags: ['halal', 'gluten-free'],
    allergens: ['crustaceans'],
    preparationTime: 22,
    isFlashSale: true,
    flashSaleEndsAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    sortOrder: 11,
  },
  {
    name: 'Biryani ya Pwani',
    description: 'Fragrant layered biryani with marinated chicken, fried onions and boiled egg.',
    category: 'rice-dishes',
    price: 780,
    spiceLevel: 'medium',
    dietaryTags: ['halal'],
    preparationTime: 30,
    isChefSpecial: true,
    sortOrder: 12,
  },
];

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    logger.info('Connected to MongoDB for seeding');

    // Clear existing
    await MenuItem.deleteMany({});
    await User.deleteMany({ email: { $in: ['admin@swahilidishes.co.ke', 'customer@test.com'] } });

    // Seed menu items
    await MenuItem.insertMany(MENU_ITEMS);
    logger.info(`✅ Seeded ${MENU_ITEMS.length} menu items`);

    // Seed admin user
    await User.create({
      firstName: 'Admin',
      lastName: 'Swahili',
      email: 'admin@swahilidishes.co.ke',
      password: 'Admin@123!',
      role: 'superadmin',
      isEmailVerified: true,
      isActive: true,
    });
    logger.info('✅ Seeded admin user: admin@swahilidishes.co.ke / Admin@123!');

    // Seed test customer
    await User.create({
      firstName: 'Amina',
      lastName: 'Test',
      email: 'customer@test.com',
      password: 'Customer@123!',
      role: 'customer',
      isEmailVerified: true,
      isActive: true,
    });
    logger.info('✅ Seeded test customer: customer@test.com / Customer@123!');

    logger.info('🌊 Database seeded successfully');
    process.exit(0);
  } catch (err) {
    logger.error(`Seed failed: ${err.message}`);
    process.exit(1);
  }
}

seed();
