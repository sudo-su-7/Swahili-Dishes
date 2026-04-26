// MongoDB init script — runs once on first container start
// Creates indexes, TTL cleanups, and base config

db = db.getSiblingDB('swahili_dishes');

// Users: unique email index
db.users.createIndex({ email: 1 }, { unique: true, name: 'users_email_unique' });
db.users.createIndex({ 'loyalty.referralCode': 1 }, { sparse: true, name: 'users_referral_code' });
db.users.createIndex({ role: 1 }, { name: 'users_role' });
db.users.createIndex({ isActive: 1 }, { name: 'users_active' });
db.users.createIndex({ createdAt: -1 }, { name: 'users_created_desc' });

// Menu items: search + category
db.menuitems.createIndex({ name: 'text', description: 'text' }, { name: 'menuitems_text_search' });
db.menuitems.createIndex({ category: 1, isAvailable: 1 }, { name: 'menuitems_cat_avail' });
db.menuitems.createIndex({ slug: 1 }, { unique: true, name: 'menuitems_slug_unique' });
db.menuitems.createIndex({ isFeatured: 1 }, { name: 'menuitems_featured' });
db.menuitems.createIndex({ isFlashSale: 1, flashSaleEndsAt: 1 }, { name: 'menuitems_flash_sale' });
db.menuitems.createIndex({ 'rating.average': -1 }, { name: 'menuitems_rating_desc' });

// Orders: customer lookup + status
db.orders.createIndex({ customer: 1, createdAt: -1 }, { name: 'orders_customer_date' });
db.orders.createIndex({ status: 1, createdAt: -1 }, { name: 'orders_status_date' });
db.orders.createIndex({ orderNumber: 1 }, { unique: true, name: 'orders_number_unique' });
db.orders.createIndex({ 'payment.mpesaTransactionId': 1 }, { sparse: true, name: 'orders_mpesa_txn' });
db.orders.createIndex({ createdAt: -1 }, { name: 'orders_date_desc' });

// Reviews: prevent duplicate reviews per order+item
db.reviews.createIndex({ menuItem: 1, customer: 1, order: 1 }, { unique: true, name: 'reviews_unique_per_order' });
db.reviews.createIndex({ menuItem: 1, score: -1 }, { name: 'reviews_item_score' });

// Promo codes
db.promocodes.createIndex({ code: 1 }, { unique: true, name: 'promos_code_unique' });
db.promocodes.createIndex({ validUntil: 1, isActive: 1 }, { name: 'promos_validity' });

print('✅ Swahili Dishes MongoDB indexes created successfully');
