/**
 * Builds backend/src/seeds/data/catalog.json from the curated selection below.
 *
 * Product photography + base descriptions come from DummyJSON's public product dataset
 * (https://dummyjson.com/products). This script only needs to be re-run when the curated
 * selection changes:
 *
 *   node scripts/build-catalog.mjs [path-to-dummyjson-products.json]
 *
 * The generated catalog.json is committed so `npm run seed` never needs network access.
 */
import crypto from 'crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'src', 'seeds', 'data', 'catalog.json');
const SOURCE = process.argv[2];

const SHIRT = ['S', 'M', 'L', 'XL', 'XXL'];
const WOMEN = ['XS', 'S', 'M', 'L', 'XL'];
const KIDS = ['2-3Y', '4-5Y', '6-7Y', '8-9Y'];
const MEN_SHOE = ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10', 'UK 11'];
const WOMEN_SHOE = ['UK 4', 'UK 5', 'UK 6', 'UK 7', 'UK 8'];

/** slug -> display name */
const SUBS = {
  'mens-shirts': "Men's Shirts",
  'dresses-tops': 'Dresses & Tops',
  smartphones: 'Smartphones',
  laptops: 'Laptops',
  tablets: 'Tablets',
  'audio-wearables': 'Audio & Wearables',
  makeup: 'Makeup',
  skincare: 'Skin & Body Care',
  fragrances: 'Fragrances',
  'home-decor': 'Home Decor',
  furniture: 'Furniture',
  'kitchen-dining': 'Kitchen & Dining',
  'mens-footwear': "Men's Footwear",
  'womens-footwear': "Women's Footwear",
  watches: 'Watches',
  bags: 'Bags & Backpacks',
  sunglasses: 'Sunglasses',
  jewellery: 'Jewellery',
  cricket: 'Cricket',
  'racquet-sports': 'Badminton & Tennis',
  'team-sports': 'Football & Basketball',
  gourmet: 'Gourmet Foods',
  wellness: 'Wellness',
  essentials: 'Everyday Essentials',
};

const CATEGORY_META = [
  { slug: 'fashion', name: 'Fashion', description: 'Everyday style, festive edits and easy wardrobe staples for the whole family.', imageFrom: 177 },
  { slug: 'electronics', name: 'Electronics', description: 'Smartphones, laptops, tablets and audio picked for work, play and everything in between.', imageFrom: 78 },
  { slug: 'beauty', name: 'Beauty', description: 'Makeup, skincare and signature fragrances from India and around the world.', imageFrom: 2 },
  { slug: 'home-living', name: 'Home & Living', description: 'Warm, useful things for your kitchen, corners and quiet evenings in.', imageFrom: 47 },
  { slug: 'footwear', name: 'Footwear', description: 'Sneakers, heels, loafers and easy slippers for every day.', imageFrom: 88 },
  { slug: 'accessories', name: 'Accessories', description: 'Watches, bags, sunglasses and jewellery that finish the look.', imageFrom: 172 },
  { slug: 'sports', name: 'Sports', description: 'Cricket, badminton, tennis and team-sport gear for the weekend ground.', imageFrom: 143 },
  { slug: 'lifestyle', name: 'Lifestyle', description: 'Small everyday indulgences: coffee, honey, protein and pantry staples.', imageFrom: 34 },
];

/** House brands (fictional) — used where the source data only had a placeholder brand. */
const HOUSE_BRANDS = new Set(['Kora Studio', 'Rivaayat', 'Mitti & Co.', 'Rasa Beauty', 'Sthaan', 'Kaarigar', 'Rasoi', 'Jalsa', 'Samay', 'Chhaap', 'Rang', 'Tara', 'Khelo', 'Beej', 'Daily Harvest', 'Bharat Pantry', 'Fuel Up', 'Ghar']);

/**
 * Curated catalogue. p = selling price in rupees, m = MRP in rupees, gst = GST %.
 * `sizes` becomes size variants; `variants` becomes storage/size labels without colour.
 */
const ITEMS = [
  // ---------------- Fashion ----------------
  { id: 83, cat: 'fashion', sub: 'mens-shirts', title: 'Blue & Black Check Cotton Shirt', brand: 'Kora Studio', p: 1299, m: 2199, gst: 12, hsn: '6205', sizes: SHIRT, colors: ['Blue'] },
  { id: 84, cat: 'fashion', sub: 'mens-shirts', title: 'Oversized Graphic Cotton Tee', brand: 'Kora Studio', p: 799, m: 1299, gst: 5, hsn: '6109', sizes: SHIRT, colors: ['Black'] },
  { id: 85, cat: 'fashion', sub: 'mens-shirts', title: 'Plaid Casual Cotton Shirt', brand: 'Rivaayat', p: 1499, m: 2499, gst: 12, hsn: '6205', sizes: SHIRT, colors: ['Brown'] },
  { id: 86, cat: 'fashion', sub: 'mens-shirts', title: 'Short Sleeve Resort Shirt', brand: 'Rivaayat', p: 999, m: 1699, gst: 5, hsn: '6205', sizes: SHIRT, colors: ['White'] },
  { id: 87, cat: 'fashion', sub: 'mens-shirts', title: "Men's Check Overshirt", brand: 'Kora Studio', p: 1399, m: 2299, gst: 12, hsn: '6205', sizes: SHIRT, colors: ['Green'] },
  { id: 177, cat: 'fashion', sub: 'dresses-tops', title: 'Black Sequinned Evening Gown', brand: 'Rivaayat', p: 4999, m: 8999, gst: 12, hsn: '6204', sizes: WOMEN, colors: ['Black'] },
  { id: 179, cat: 'fashion', sub: 'dresses-tops', title: 'Corset Top & Skirt Co-ord Set', brand: 'Rivaayat', p: 3299, m: 5499, gst: 12, hsn: '6204', sizes: WOMEN, colors: ['Black'] },
  { id: 180, cat: 'fashion', sub: 'dresses-tops', title: 'Pea Green A-Line Midi Dress', brand: 'Rivaayat', p: 1899, m: 2999, gst: 12, hsn: '6204', sizes: WOMEN, colors: ['Green'] },
  { id: 181, cat: 'fashion', sub: 'dresses-tops', title: 'Red & Black Power Suit Set', brand: 'Rivaayat', p: 5499, m: 8999, gst: 12, hsn: '6204', sizes: WOMEN, colors: ['Red'] },
  { id: 162, cat: 'fashion', sub: 'dresses-tops', title: "Girls' Blue Cotton Frock", brand: 'Mitti & Co.', p: 699, m: 1099, gst: 5, hsn: '6104', sizes: KIDS, colors: ['Blue'] },
  { id: 163, cat: 'fashion', sub: 'dresses-tops', title: "Girls' Sunny Day Summer Dress", brand: 'Mitti & Co.', p: 799, m: 1299, gst: 5, hsn: '6104', sizes: KIDS, colors: ['Yellow'] },
  { id: 164, cat: 'fashion', sub: 'dresses-tops', title: 'Grey Tiered Midi Dress', brand: 'Kora Studio', p: 1599, m: 2499, gst: 12, hsn: '6204', sizes: WOMEN, colors: ['Grey'] },
  { id: 165, cat: 'fashion', sub: 'dresses-tops', title: 'Short Cotton A-Line Frock', brand: 'Mitti & Co.', p: 599, m: 949, gst: 5, hsn: '6104', sizes: KIDS, colors: ['Pink'] },
  { id: 166, cat: 'fashion', sub: 'dresses-tops', title: 'Tartan Check Pinafore Dress', brand: 'Mitti & Co.', p: 899, m: 1399, gst: 5, hsn: '6104', sizes: KIDS, colors: ['Red'] },

  // ---------------- Electronics ----------------
  { id: 78, cat: 'electronics', sub: 'laptops', title: 'Apple MacBook Pro 14-inch (Space Grey)', brand: 'Apple', p: 169900, m: 199900, gst: 18, hsn: '8471', variants: ['512GB SSD', '1TB SSD'] },
  { id: 79, cat: 'electronics', sub: 'laptops', title: 'Asus Zenbook Pro Duo 15 Dual-Screen Laptop', brand: 'Asus', p: 159990, m: 189990, gst: 18, hsn: '8471', variants: ['512GB SSD', '1TB SSD'] },
  { id: 82, cat: 'electronics', sub: 'laptops', title: 'Dell XPS 13 9300 Laptop', brand: 'Dell', p: 129990, m: 149990, gst: 18, hsn: '8471', variants: ['512GB SSD', '1TB SSD'] },
  { id: 123, cat: 'electronics', sub: 'smartphones', title: 'Apple iPhone 13 Pro', brand: 'Apple', p: 99900, m: 119900, gst: 18, hsn: '8517', variants: ['128GB', '256GB'] },
  { id: 126, cat: 'electronics', sub: 'smartphones', title: 'Oppo F19 Pro+ 5G', brand: 'Oppo', p: 24990, m: 27990, gst: 18, hsn: '8517', variants: ['128GB', '256GB'] },
  { id: 128, cat: 'electronics', sub: 'smartphones', title: 'Realme C35', brand: 'Realme', p: 11499, m: 13999, gst: 18, hsn: '8517', variants: ['64GB', '128GB'] },
  { id: 130, cat: 'electronics', sub: 'smartphones', title: 'Realme XT', brand: 'Realme', p: 15999, m: 19999, gst: 18, hsn: '8517', variants: ['128GB', '256GB'] },
  { id: 133, cat: 'electronics', sub: 'smartphones', title: 'Samsung Galaxy S10', brand: 'Samsung', p: 39999, m: 49999, gst: 18, hsn: '8517', variants: ['128GB', '512GB'] },
  { id: 134, cat: 'electronics', sub: 'smartphones', title: 'Vivo S1', brand: 'Vivo', p: 17990, m: 19990, gst: 18, hsn: '8517', variants: ['128GB'] },
  { id: 159, cat: 'electronics', sub: 'tablets', title: 'Apple iPad Mini (2021, Starlight)', brand: 'Apple', p: 44900, m: 49900, gst: 18, hsn: '8471', variants: ['64GB', '256GB'] },
  { id: 160, cat: 'electronics', sub: 'tablets', title: 'Samsung Galaxy Tab S8+ (Grey)', brand: 'Samsung', p: 64999, m: 74999, gst: 18, hsn: '8471', variants: ['128GB', '256GB'] },
  { id: 161, cat: 'electronics', sub: 'tablets', title: 'Samsung Galaxy Tab (Wi-Fi, White)', brand: 'Samsung', p: 21999, m: 27999, gst: 18, hsn: '8471', variants: ['64GB', '128GB'] },
  { id: 99, cat: 'electronics', sub: 'audio-wearables', title: 'Amazon Echo Plus (2nd Gen) Smart Speaker', brand: 'Amazon', p: 9999, m: 12999, gst: 18, hsn: '8518' },
  { id: 100, cat: 'electronics', sub: 'audio-wearables', title: 'Apple AirPods (2nd Gen)', brand: 'Apple', p: 10999, m: 12900, gst: 18, hsn: '8518' },
  { id: 101, cat: 'electronics', sub: 'audio-wearables', title: 'Apple AirPods Max (Silver)', brand: 'Apple', p: 54900, m: 59900, gst: 18, hsn: '8518' },
  { id: 103, cat: 'electronics', sub: 'audio-wearables', title: 'Apple HomePod mini (Space Grey)', brand: 'Apple', p: 8999, m: 9900, gst: 18, hsn: '8518' },
  { id: 104, cat: 'electronics', sub: 'audio-wearables', title: 'Apple 20W USB-C Power Adapter', brand: 'Apple', p: 1699, m: 1900, gst: 18, hsn: '8504' },
  { id: 107, cat: 'electronics', sub: 'audio-wearables', title: 'Beats Flex Wireless Earphones', brand: 'Beats', p: 4499, m: 5500, gst: 18, hsn: '8518' },

  // ---------------- Beauty ----------------
  { id: 1, cat: 'beauty', sub: 'makeup', title: 'Essence Lash Princess Volume Mascara', brand: 'Essence', p: 549, m: 699, gst: 18, hsn: '3304' },
  { id: 2, cat: 'beauty', sub: 'makeup', title: 'Rasa 12-Shade Eyeshadow Palette with Mirror', brand: 'Rasa Beauty', p: 899, m: 1299, gst: 18, hsn: '3304' },
  { id: 3, cat: 'beauty', sub: 'makeup', title: 'Rasa Loose Setting Powder', brand: 'Rasa Beauty', p: 649, m: 899, gst: 18, hsn: '3304' },
  { id: 4, cat: 'beauty', sub: 'makeup', title: 'Rasa Velvet Matte Lipstick – Classic Red', brand: 'Rasa Beauty', p: 499, m: 699, gst: 18, hsn: '3304' },
  { id: 5, cat: 'beauty', sub: 'makeup', title: 'Rasa Glossy Nail Polish – Red', brand: 'Rasa Beauty', p: 249, m: 349, gst: 18, hsn: '3304' },
  { id: 118, cat: 'beauty', sub: 'skincare', title: 'Attitude Super Leaves Hand Soap', brand: 'Attitude', p: 399, m: 499, gst: 18, hsn: '3401' },
  { id: 119, cat: 'beauty', sub: 'skincare', title: 'Olay Ultra Moisture Shea Butter Body Wash', brand: 'Olay', p: 549, m: 649, gst: 18, hsn: '3401' },
  { id: 120, cat: 'beauty', sub: 'skincare', title: 'Vaseline Men Body & Face Lotion', brand: 'Vaseline', p: 349, m: 425, gst: 18, hsn: '3304' },
  { id: 6, cat: 'beauty', sub: 'fragrances', title: 'Calvin Klein CK One Eau de Toilette (100ml)', brand: 'Calvin Klein', p: 4299, m: 5500, gst: 18, hsn: '3303' },
  { id: 7, cat: 'beauty', sub: 'fragrances', title: 'Chanel Coco Noir Eau de Parfum (100ml)', brand: 'Chanel', p: 12999, m: 14500, gst: 18, hsn: '3303' },
  { id: 8, cat: 'beauty', sub: 'fragrances', title: "Dior J'adore Eau de Parfum (100ml)", brand: 'Dior', p: 11499, m: 13200, gst: 18, hsn: '3303' },
  { id: 9, cat: 'beauty', sub: 'fragrances', title: 'Dolce & Gabbana Dolce Shine Eau de Parfum (75ml)', brand: 'Dolce & Gabbana', p: 8499, m: 10500, gst: 18, hsn: '3303', stock: 'low' },
  { id: 10, cat: 'beauty', sub: 'fragrances', title: 'Gucci Bloom Eau de Parfum (100ml)', brand: 'Gucci', p: 9499, m: 11000, gst: 18, hsn: '3303' },

  // ---------------- Home & Living ----------------
  { id: 43, cat: 'home-living', sub: 'home-decor', title: 'Rope Hanging Swing Jhula', brand: 'Sthaan', p: 4999, m: 6999, gst: 18, hsn: '9403' },
  { id: 44, cat: 'home-living', sub: 'home-decor', title: 'Family Tree Photo Frame Wall Art', brand: 'Sthaan', p: 1499, m: 1999, gst: 18, hsn: '9405' },
  { id: 45, cat: 'home-living', sub: 'home-decor', title: 'Showpiece Faux Plant with Pot', brand: 'Sthaan', p: 1299, m: 1799, gst: 18, hsn: '9405' },
  { id: 46, cat: 'home-living', sub: 'home-decor', title: 'Ceramic Plant Pot', brand: 'Sthaan', p: 699, m: 899, gst: 18, hsn: '6914' },
  { id: 47, cat: 'home-living', sub: 'home-decor', title: 'Warm Glow Table Lamp', brand: 'Sthaan', p: 2499, m: 3299, gst: 18, hsn: '9405' },
  { id: 13, cat: 'home-living', sub: 'furniture', title: 'African Cherry Bedside Table', brand: 'Kaarigar', p: 18999, m: 24999, gst: 18, hsn: '9403' },
  { id: 51, cat: 'home-living', sub: 'kitchen-dining', title: 'Rasoi 500W Blender with Blender Jar', brand: 'Rasoi', p: 2999, m: 3999, gst: 18, hsn: '8509' },
  { id: 52, cat: 'home-living', sub: 'kitchen-dining', title: 'Carbon Steel Kadhai Wok', brand: 'Rasoi', p: 1499, m: 1999, gst: 18, hsn: '7323' },
  { id: 53, cat: 'home-living', sub: 'kitchen-dining', title: 'Acacia Wood Chopping Board', brand: 'Rasoi', p: 799, m: 1099, gst: 18, hsn: '4419' },
  { id: 56, cat: 'home-living', sub: 'kitchen-dining', title: 'Rasoi Induction Cooktop', brand: 'Rasoi', p: 3299, m: 4499, gst: 18, hsn: '8516' },
  { id: 61, cat: 'home-living', sub: 'kitchen-dining', title: 'Rasoi 300W Hand Blender', brand: 'Rasoi', p: 1399, m: 1899, gst: 18, hsn: '8509' },
  { id: 64, cat: 'home-living', sub: 'kitchen-dining', title: 'Stainless Steel Chef Knife', brand: 'Rasoi', p: 899, m: 1299, gst: 18, hsn: '8211', stock: 'low' },
  { id: 65, cat: 'home-living', sub: 'kitchen-dining', title: 'Insulated Lunch Box with 3 Containers', brand: 'Rasoi', p: 699, m: 999, gst: 18, hsn: '3924' },
  { id: 66, cat: 'home-living', sub: 'kitchen-dining', title: 'Rasoi 23L Solo Microwave Oven', brand: 'Rasoi', p: 7999, m: 9999, gst: 18, hsn: '8516' },
  { id: 68, cat: 'home-living', sub: 'kitchen-dining', title: 'Non-Stick Dosa Tawa', brand: 'Rasoi', p: 1199, m: 1699, gst: 18, hsn: '7615' },
  { id: 71, cat: 'home-living', sub: 'kitchen-dining', title: 'Stainless Steel Stock Pot with Glass Lid', brand: 'Rasoi', p: 1999, m: 2799, gst: 18, hsn: '7323' },
  { id: 76, cat: 'home-living', sub: 'kitchen-dining', title: 'Wooden Rolling Pin (Belan)', brand: 'Rasoi', p: 299, m: 399, gst: 18, hsn: '4419' },

  // ---------------- Footwear ----------------
  { id: 88, cat: 'footwear', sub: 'mens-footwear', title: 'Nike Air Jordan 1 Retro High (Red & Black)', brand: 'Nike', p: 13999, m: 16995, gst: 18, hsn: '6404', sizes: MEN_SHOE, colors: ['Red/Black'], stock: 'low' },
  { id: 90, cat: 'footwear', sub: 'mens-footwear', title: 'Puma Future Rider Trainers', brand: 'Puma', p: 5499, m: 7999, gst: 18, hsn: '6404', sizes: MEN_SHOE, colors: ['White'] },
  { id: 91, cat: 'footwear', sub: 'mens-footwear', title: 'Off-White Low-Top Sports Sneakers', brand: 'Off White', p: 15999, m: 19999, gst: 18, hsn: '6404', sizes: MEN_SHOE, colors: ['White/Red'] },
  { id: 185, cat: 'footwear', sub: 'womens-footwear', title: 'Black & Brown Everyday Slippers', brand: 'Jalsa', p: 599, m: 899, gst: 5, hsn: '6402', sizes: WOMEN_SHOE, colors: ['Black/Brown'], stock: 'low' },
  { id: 186, cat: 'footwear', sub: 'womens-footwear', title: 'Calvin Klein Heeled Pumps', brand: 'Calvin Klein', p: 7499, m: 9500, gst: 18, hsn: '6404', sizes: WOMEN_SHOE, colors: ['Black'] },
  { id: 187, cat: 'footwear', sub: 'womens-footwear', title: 'Golden Embellished Heels', brand: 'Jalsa', p: 2299, m: 3499, gst: 18, hsn: '6404', sizes: WOMEN_SHOE, colors: ['Gold'] },
  { id: 188, cat: 'footwear', sub: 'womens-footwear', title: 'Pampi Casual Loafers', brand: 'Pampi', p: 1299, m: 1799, gst: 18, hsn: '6404', sizes: WOMEN_SHOE, colors: ['Tan'] },
  { id: 189, cat: 'footwear', sub: 'womens-footwear', title: 'Red Block Heel Sandals', brand: 'Jalsa', p: 1899, m: 2599, gst: 18, hsn: '6404', sizes: WOMEN_SHOE, colors: ['Red'], stock: 'low' },

  // ---------------- Accessories ----------------
  { id: 93, cat: 'accessories', sub: 'watches', title: 'Samay Brown Leather Belt Watch', brand: 'Samay', p: 2999, m: 4499, gst: 18, hsn: '9102' },
  { id: 193, cat: 'accessories', sub: 'watches', title: 'Gold-Tone Bracelet Watch for Women', brand: 'Samay', p: 2499, m: 3499, gst: 18, hsn: '9102', stock: 'out' },
  { id: 194, cat: 'accessories', sub: 'watches', title: "Women's Classic Wrist Watch", brand: 'Samay', p: 1899, m: 2599, gst: 18, hsn: '9102' },
  { id: 172, cat: 'accessories', sub: 'bags', title: 'Blue Tote Handbag', brand: 'Chhaap', p: 1799, m: 2499, gst: 18, hsn: '4202' },
  { id: 173, cat: 'accessories', sub: 'bags', title: 'Heshe Leather Shoulder Bag', brand: 'Heshe', p: 8999, m: 11499, gst: 18, hsn: '4202' },
  { id: 175, cat: 'accessories', sub: 'bags', title: 'White Faux Leather Mini Backpack', brand: 'Chhaap', p: 1599, m: 2299, gst: 18, hsn: '4202' },
  { id: 176, cat: 'accessories', sub: 'bags', title: 'Black Structured Handbag', brand: 'Chhaap', p: 2099, m: 2999, gst: 18, hsn: '4202' },
  { id: 154, cat: 'accessories', sub: 'sunglasses', title: 'Rang Classic Black Wayfarer Sunglasses', brand: 'Rang', p: 1299, m: 1999, gst: 18, hsn: '9004' },
  { id: 155, cat: 'accessories', sub: 'sunglasses', title: 'Rang Polarised Aviator Sunglasses', brand: 'Rang', p: 1699, m: 2499, gst: 18, hsn: '9004', stock: 'low' },
  { id: 156, cat: 'accessories', sub: 'sunglasses', title: 'Rang Retro Green Frame Sunglasses', brand: 'Rang', p: 1499, m: 2199, gst: 18, hsn: '9004' },
  { id: 158, cat: 'accessories', sub: 'sunglasses', title: 'Rang UV400 Everyday Sunglasses', brand: 'Rang', p: 999, m: 1499, gst: 18, hsn: '9004' },
  { id: 182, cat: 'accessories', sub: 'jewellery', title: 'Tara Green Crystal Drop Earrings', brand: 'Tara', p: 799, m: 1199, gst: 3, hsn: '7117' },
  { id: 183, cat: 'accessories', sub: 'jewellery', title: 'Tara Emerald-Tone Oval Earrings', brand: 'Tara', p: 899, m: 1399, gst: 3, hsn: '7117' },
  { id: 184, cat: 'accessories', sub: 'jewellery', title: 'Tara Tropical Statement Earrings', brand: 'Tara', p: 599, m: 899, gst: 3, hsn: '7117', stock: 'low' },

  // ---------------- Sports ----------------
  { id: 142, cat: 'sports', sub: 'cricket', title: 'Khelo Leather Cricket Ball (Red)', brand: 'Khelo', p: 399, m: 599, gst: 12, hsn: '9506' },
  { id: 143, cat: 'sports', sub: 'cricket', title: 'Khelo Kashmir Willow Cricket Bat', brand: 'Khelo', p: 2999, m: 4499, gst: 12, hsn: '9506', variants: ['Size 5', 'Size 6', 'Full Size (SH)'] },
  { id: 144, cat: 'sports', sub: 'cricket', title: 'Khelo Cricket Helmet with Visor', brand: 'Khelo', p: 2199, m: 2999, gst: 12, hsn: '9506', variants: ['Medium', 'Large'] },
  { id: 145, cat: 'sports', sub: 'cricket', title: 'Khelo Cricket Wicket Set (3 Stumps & Bails)', brand: 'Khelo', p: 1499, m: 1999, gst: 12, hsn: '9506' },
  { id: 146, cat: 'sports', sub: 'racquet-sports', title: 'Khelo Feather Shuttlecocks (Pack of 10)', brand: 'Khelo', p: 549, m: 699, gst: 12, hsn: '9507' },
  { id: 151, cat: 'sports', sub: 'racquet-sports', title: 'Khelo Tennis Balls (Pack of 3)', brand: 'Khelo', p: 249, m: 349, gst: 12, hsn: '9506' },
  { id: 152, cat: 'sports', sub: 'racquet-sports', title: 'Khelo Alloy Tennis Racket', brand: 'Khelo', p: 1999, m: 2799, gst: 12, hsn: '9506', stock: 'low' },
  { id: 140, cat: 'sports', sub: 'team-sports', title: 'Khelo Rubber Basketball (Size 7)', brand: 'Khelo', p: 999, m: 1399, gst: 12, hsn: '9506' },
  { id: 147, cat: 'sports', sub: 'team-sports', title: 'Khelo Match Football (Size 5)', brand: 'Khelo', p: 1099, m: 1599, gst: 12, hsn: '9506' },
  { id: 153, cat: 'sports', sub: 'team-sports', title: 'Khelo Volleyball (Size 5)', brand: 'Khelo', p: 899, m: 1199, gst: 12, hsn: '9506', stock: 'out' },

  // ---------------- Lifestyle ----------------
  { id: 27, cat: 'lifestyle', sub: 'gourmet', title: 'Beej Raw Forest Honey (500g)', brand: 'Beej', p: 499, m: 650, gst: 5, hsn: '0409' },
  { id: 29, cat: 'lifestyle', sub: 'gourmet', title: 'Daily Harvest Mixed Fruit Juice (1L)', brand: 'Daily Harvest', p: 149, m: 180, gst: 12, hsn: '2009' },
  { id: 34, cat: 'lifestyle', sub: 'gourmet', title: 'Nescafe Classic Instant Coffee (200g)', brand: 'Nescafe', p: 625, m: 680, gst: 5, hsn: '0901' },
  { id: 38, cat: 'lifestyle', sub: 'gourmet', title: 'Bharat Pantry Basmati Rice (5kg)', brand: 'Bharat Pantry', p: 749, m: 899, gst: 5, hsn: '1006' },
  { id: 36, cat: 'lifestyle', sub: 'wellness', title: 'Fuel Up Whey Protein – Chocolate (1kg)', brand: 'Fuel Up', p: 2499, m: 3299, gst: 18, hsn: '2106' },
  { id: 41, cat: 'lifestyle', sub: 'essentials', title: 'Ghar Bamboo Facial Tissue Box (100 pulls)', brand: 'Ghar', p: 199, m: 249, gst: 18, hsn: '4818' },
];

const rnd = (seed) => parseInt(crypto.createHash('md5').update(String(seed)).digest('hex').slice(0, 8), 16);
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const rupees = (n) => Math.round(n);
const pick = (seed, arr) => arr[rnd(seed) % arr.length];

const BASE_SPECS = {
  fashion: { Fabric: 'Cotton blend', Fit: 'Regular fit', Care: 'Machine wash cold, do not bleach' },
  'mens-shirts': { Fabric: '100% cotton', Fit: 'Regular fit', Sleeve: 'Long sleeve (short sleeve on resort styles)' },
  'dresses-tops': { Fabric: 'Soft woven blend', Fit: 'True to size', Occasion: 'Casual & festive' },
};

function specsFor(it, d, extra) {
  const specs = [];
  const add = (label, value) => {
    if (value === undefined || value === null || value === '' || specs.some((s) => s.label === label)) return;
    specs.push({ label, value: String(value) });
  };
  const house = HOUSE_BRANDS.has(it.brand);
  add('Brand', it.brand);
  add('Model / SKU', d.sku);
  if (house) add('Country of Origin', 'India');

  switch (it.sub) {
    case 'mens-shirts':
      add('Fabric', '100% Cotton'); add('Pattern', /Check|Plaid|Tartan/i.test(it.title) ? 'Check' : 'Solid / Print');
      add('Fit', 'Regular Fit'); add('Sleeve', /Short Sleeve/i.test(it.title) ? 'Short Sleeve' : 'Long Sleeve');
      add('Care', 'Machine wash cold'); break;
    case 'dresses-tops':
      add('Fabric', /Girls'/i.test(it.title) ? '100% Cotton' : 'Woven poly-blend');
      add('Fit', /Girls'/i.test(it.title) ? 'Relaxed fit' : 'Fit & flare'); add('Occasion', 'Casual, Party & Festive');
      add('Care', /Girls'/i.test(it.title) ? 'Gentle machine wash' : 'Dry clean recommended'); break;
    case 'laptops':
      add('Storage Options', it.variants?.join(' / ')); add('Warranty', d.warrantyInformation ?? '1 year warranty');
      add('Package Contents', 'Laptop, power adapter, user guide'); break;
    case 'smartphones':
      add('Storage Options', it.variants?.join(' / ')); add('Network', /5G/i.test(it.title) ? '5G' : '4G LTE');
      add('Warranty', d.warrantyInformation ?? '1 year warranty'); add('In the Box', 'Handset, charger, cable, documentation'); break;
    case 'tablets':
      add('Storage Options', it.variants?.join(' / ')); add('Connectivity', /Wi-Fi/i.test(it.title) ? 'Wi-Fi' : 'Wi-Fi + Cellular');
      add('Warranty', d.warrantyInformation ?? '1 year warranty'); break;
    case 'audio-wearables':
      add('Connectivity', 'Bluetooth / Wireless'); add('Warranty', d.warrantyInformation ?? '1 year warranty');
      add('In the Box', 'Device, charging cable, quick start guide'); break;
    case 'makeup':
      add('Finish', /Powder|Setting/i.test(it.title) ? 'Matte' : 'Natural / Buildable'); add('Skin Type', 'All skin types');
      add('Shelf Life', '36 months from manufacture'); break;
    case 'skincare':
      add('Skin Type', 'All skin types'); add('Shelf Life', '24 months from manufacture'); add('Usage', 'Daily'); break;
    case 'fragrances': {
      const ml = it.title.match(/\((\d+)\s?ml\)/i)?.[1];
      add('Volume', ml ? `${ml} ml` : '100 ml'); add('Fragrance Family', /Bloom|J'adore|Coco/i.test(it.title) ? 'Floral' : 'Fresh / Citrus');
      add('Shelf Life', '36 months from manufacture'); break;
    }
    case 'home-decor':
      add('Material', /Lamp/i.test(it.title) ? 'Metal & fabric shade' : /Plant|Pot/i.test(it.title) ? 'Ceramic' : 'Mango wood & iron');
      add('Room', 'Living room, bedroom'); add('Care', 'Wipe clean with a dry cloth'); break;
    case 'furniture':
      add('Material', /Sofa|Chair/i.test(it.title) ? 'Solid wood frame, premium upholstery' : 'Solid wood');
      add('Assembly', /Sofa|Table/i.test(it.title) ? 'Minimal assembly required' : 'Pre-assembled'); add('Care', 'Wipe with a soft dry cloth'); break;
    case 'kitchen-dining':
      add('Material', /Knife/i.test(it.title) ? 'Stainless steel' : /Wooden|Acacia/i.test(it.title) ? 'Acacia wood' : /Lunch/i.test(it.title) ? 'Food-grade stainless steel' : 'Stainless steel');
      add('Induction Compatible', /Kadhai|Tawa|Pot/i.test(it.title) ? 'Yes' : 'Not applicable');
      add('Warranty', /Rasoi \d|Microwave|Cooktop|Blender/i.test(it.title) ? '1 year warranty' : '6 months against manufacturing defects'); break;
    case 'mens-footwear':
    case 'womens-footwear':
      add('Upper Material', /Jordan|Pumps|Heel/i.test(it.title) ? 'Leather / synthetic blend' : 'Mesh & synthetic');
      add('Sole', 'Rubber'); add('Closure', /Slipper|Loafers|Pumps/i.test(it.title) ? 'Slip-on' : 'Lace-up / slip-on');
      add('Care', 'Wipe with a damp cloth, air dry'); break;
    case 'watches':
      add('Strap Material', /Leather/i.test(it.title) ? 'Genuine leather' : 'Stainless steel');
      add('Movement', /Longines|Rolex/i.test(it.title) ? 'Automatic' : 'Quartz');
      add('Water Resistance', /Rolex/i.test(it.title) ? '300 m' : /Longines/i.test(it.title) ? '50 m' : '30 m');
      add('Warranty', /Rolex|Longines/i.test(it.title) ? '5 year international warranty' : '2 year warranty'); break;
    case 'bags':
      add('Material', /Leather/i.test(it.title) && !/Faux/i.test(it.title) ? 'Genuine leather' : 'Vegan leather / fabric');
      add('Closure', 'Zip'); add('Compartments', '2 main + 1 zip pocket'); add('Care', 'Wipe with a soft dry cloth'); break;
    case 'sunglasses':
      add('Frame Material', 'Acetate & metal'); add('Lens', /Polarised/i.test(it.title) ? 'Polarised, UV400' : 'UV400 protection');
      add('Shape', /Aviator/i.test(it.title) ? 'Aviator' : 'Wayfarer / square'); add('In the Box', 'Sunglasses, microfiber pouch, cleaning cloth'); break;
    case 'jewellery':
      add('Material', 'Brass with gold-tone plating'); add('Stone', 'Crystal'); add('Closure', 'Push back'); add('Care', 'Keep away from water and perfume'); break;
    case 'cricket':
      add('Material', /Bat/i.test(it.title) ? 'Kashmir willow' : /Helmet/i.test(it.title) ? 'High-impact ABS shell' : /Ball/i.test(it.title) ? 'Alum-tanned leather' : 'Seasoned wood');
      add('Suitable For', 'Men & juniors'); add('Level', 'Club & recreational'); break;
    case 'racquet-sports':
      add('Material', /Racket/i.test(it.title) ? 'Alloy frame, nylon strings' : /Shuttle/i.test(it.title) ? 'Feather & cork' : 'Rubber');
      add('Suitable For', 'Beginners & club players'); break;
    case 'team-sports':
      add('Material', 'Rubber / synthetic leather'); add('Size', it.title.match(/Size \d/i)?.[0] ?? 'Standard'); add('Suitable For', 'Training & match play'); break;
    case 'gourmet':
      add('Net Quantity', it.title.match(/\(([^)]+)\)/)?.[1] ?? '1 unit'); add('Shelf Life', /Honey/i.test(it.title) ? '18 months' : /Rice/i.test(it.title) ? '12 months' : '9 months');
      add('Storage', 'Store in a cool, dry place'); add('FSSAI Licence No.', '10024031000123'); break;
    case 'wellness':
      add('Net Quantity', '1 kg'); add('Serving Size', '30 g (1 scoop)'); add('Shelf Life', '18 months'); add('Storage', 'Store in a cool, dry place'); break;
    case 'essentials':
      add('Net Quantity', '100 pulls'); add('Material', 'Bamboo pulp'); add('Disposable', 'Yes'); break;
    default: break;
  }
  // dataset-sourced extra facts (useful for larger items)
  if (['laptops', 'tablets', 'furniture', 'kitchen-dining', 'audio-wearables'].includes(it.sub) && d.dimensions) {
    add('Package Dimensions', `${d.dimensions.width} × ${d.dimensions.height} × ${d.dimensions.depth} cm`);
  }
  for (const [k, v] of Object.entries(extra)) add(k, v);
  return specs;
}

function makeVariants(it, d, slug) {
  const prefix = (it.brand.split(/\s+/)[0] + '-' + slug).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 22);
  const combos = [];
  if (it.variants) {
    it.variants.forEach((v, i) => combos.push({ label: v, code: `V${i + 1}` }));
  } else if (it.sizes?.length) {
    const colors = it.colors?.length ? it.colors : [undefined];
    for (const c of colors) for (const s of it.sizes) combos.push({ label: s, color: c });
  } else {
    combos.push({ label: undefined });
  }
  let remaining = it.stock === 'out' ? 0 : it.stock === 'low' ? 2 + (rnd(slug + 'stock') % 6) : 6 + (rnd(slug + 'stock') % 40);
  return combos.map((c, i) => {
    const size = c.label;
    const color = c.color;
    const code = size ? `-${String(size).replace(/[^A-Za-z0-9]+/g, '').toUpperCase().slice(0, 6)}` : '';
    const colorCode = color ? `-${color.replace(/[^A-Za-z0-9]+/g, '').toUpperCase().slice(0, 4)}` : '';
    let stock;
    if (it.stock === 'out') stock = 0;
    else if (it.stock === 'low') stock = Math.max(0, Math.round(remaining / Math.max(1, combos.length - i)) + (rnd(slug + i) % 2));
    else stock = 3 + (rnd(slug + '#v' + i) % 28);
    remaining = Math.max(0, remaining - stock);
    return { sku: `${prefix}${code}${colorCode}-${String(i + 1).padStart(2, '0')}`, ...(size ? { size: String(size) } : {}), ...(color ? { color } : {}), stock };
  });
}

async function build() {
  const source = SOURCE
    ? JSON.parse(fs.readFileSync(SOURCE, 'utf8'))
    : (await (await fetch('https://dummyjson.com/products?limit=200')).json()).products;
  const byId = new Map(source.map((p) => [p.id, p]));
  const seenSlugs = new Set();
  const products = [];
  const reviewPool = [];

  for (const it of ITEMS) {
    const d = byId.get(it.id);
    if (!d) throw new Error(`Source product ${it.id} not found`);
    let slug = slugify(it.title);
    if (seenSlugs.has(slug)) slug = `${slug}-${it.id}`;
    seenSlugs.add(slug);

    // Keep the source description but swap in the new title/brand where they changed.
    let description = d.description;
    if (d.title) description = description.split(d.title).join(it.title);
    if (d.brand && d.brand !== it.brand) description = description.replace(new RegExp(d.brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), it.brand);
    description = description.trim();
    if (!/[.!?]$/.test(description)) description += '.';

    const variants = makeVariants(it, d, slug);
    const totalStock = variants.reduce((n, v) => n + v.stock, 0);
    const price = rupees(it.p) * 100;
    const mrp = rupees(it.m) * 100;
    const discountPercent = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
    const ratingAverage = Math.round((3.9 + (rnd(slug + 'rating') % 10) / 10) * 10) / 10;
    const ratingCount = 18 + (rnd(slug + 'rc') % 1450);
    const soldCount = 12 + (rnd(slug + 'sold') % 420);
    const returnDays = ['fashion', 'footwear', 'accessories', 'sports', 'home-living'].includes(it.cat) ? (it.cat === 'home-living' && it.sub === 'furniture' ? 10 : 7) : ['beauty', 'lifestyle'].includes(it.cat) ? 0 : 7;
    const tags = [...new Set([...(d.tags ?? []), it.cat, it.sub, it.brand, SUBS[it.sub]].map((t) => String(t).toLowerCase()))].slice(0, 12);

    products.push({
      seedId: it.id,
      title: it.title,
      slug,
      brand: it.brand,
      category: it.cat,
      subcategory: it.sub,
      description,
      price,
      compareAtPrice: mrp,
      discountPercent,
      gstRate: it.gst,
      hsnCode: it.hsn,
      images: d.images.map((_, i) => `/images/products/${slug}/${String(i + 1).padStart(2, '0')}.webp`),
      tags,
      specs: specsFor(it, d, it.specs ?? {}),
      variants,
      ratingAverage,
      ratingCount,
      soldCount,
      totalStock,
      returnDays,
      isFeatured: false,
      isTrending: false,
      isBestseller: false,
      isNewArrival: false,
      isDemoData: true,
    });

    // Seed reviews (3 per product) from demo customers — written into catalog for deterministic seeding.
    const names = ['Ananya Iyer', 'Rohan Mehta', 'Priya Nair', 'Arjun Reddy', 'Sneha Kulkarni'];
    const titles = ['Really good buy', 'Worth every rupee', 'Better than expected', 'Happy with this purchase', 'Good quality, quick delivery', 'Does the job well'];
    const bodies = [
      `Bought this for everyday use and it has held up really well. Packaging was neat and delivery to ${pick(slug + 'c', ['Chennai', 'Bengaluru', 'Hyderabad', 'Mumbai', 'Pune', 'Coimbatore'])} was quick.`,
      `Quality is exactly as shown in the photos. For the price, this is excellent value. Would recommend to friends and family.`,
      `Using it for a few weeks now. It looks premium and feels sturdy. ShopZone's delivery updates were accurate too.`,
      `Second order from ShopZone and I'm impressed again. The ${it.title.toLowerCase()} is genuine and well packed.`,
    ];
    for (let i = 0; i < 3; i++) {
      const base = Math.round(ratingAverage);
      const r = Math.max(3, Math.min(5, base + (i === 2 && ratingAverage < 4.4 ? -1 : 0)));
      reviewPool.push({
        productSlug: slug,
        rating: r,
        title: pick(slug + 'rt' + i, titles),
        body: pick(slug + 'rb' + i, bodies),
        reviewerName: pick(slug + 'rn' + i, names),
        daysAgo: 3 + (rnd(slug + 'd' + i) % 60),
      });
    }
  }

  // Flags: ensure every category gets a healthy mix.
  const byCat = new Map();
  for (const p of products) {
    if (!byCat.has(p.category)) byCat.set(p.category, []);
    byCat.get(p.category).push(p);
  }
  for (const list of byCat.values()) {
    [...list].sort((a, b) => b.soldCount - a.soldCount).forEach((p, i) => { p.isBestseller = i < Math.min(3, list.length); });
    [...list].sort((a, b) => b.ratingAverage * Math.log(b.ratingCount) - a.ratingAverage * Math.log(a.ratingCount)).forEach((p, i) => { p.isTrending = i < Math.min(4, list.length); });
    list.filter((_, i) => i % 4 === 0 || i === list.length - 1).slice(0, 3).forEach((p) => { p.isNewArrival = true; });
    list.filter((_, i) => i % 3 === 0).slice(0, 3).forEach((p) => { p.isFeatured = true; });
  }

  const imageFor = (id) => products.find((x) => x.seedId === id)?.images?.[0] ?? '';
  const categories = CATEGORY_META.map((c, idx) => ({
    slug: c.slug,
    name: c.name,
    description: c.description,
    image: imageFor(c.imageFrom),
    sortOrder: idx + 1,
    subcategories: [...new Set(products.filter((p) => p.category === c.slug).map((p) => p.subcategory))].map((s) => ({ slug: s, name: SUBS[s] ?? s })),
  }));

  const out = {
    generatedFrom: 'DummyJSON products dataset (https://dummyjson.com/products) — curated, repriced and localised for ShopZone',
    generatedAt: new Date().toISOString(),
    categories,
    products,
    reviews: reviewPool,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  const counts = Object.fromEntries(categories.map((c) => [c.slug, products.filter((p) => p.category === c.slug).length]));
  console.log(`Wrote ${products.length} products, ${reviewPool.length} reviews, ${categories.length} categories -> ${OUT}`);
  console.log('Per category:', counts);
  console.log('GST rates:', [...new Set(products.map((p) => p.gstRate))].sort((a, b) => a - b).join(', '));
  console.log('Out of stock:', products.filter((p) => p.totalStock === 0).map((p) => p.title).join(', '));
  console.log('Low stock:', products.filter((p) => p.totalStock > 0 && p.totalStock <= 8).map((p) => `${p.title} (${p.totalStock})`).join(', '));
  const size = fs.statSync(OUT).size;
  console.log('Catalog size:', (size / 1024).toFixed(1), 'KB');
}

build().catch((e) => {
  console.error(e);
  process.exit(1);
});
