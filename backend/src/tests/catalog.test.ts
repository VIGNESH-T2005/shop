import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { clearDb, makeProduct, startDb, stopDb } from './helpers';

const app = createApp();
const H = { 'X-Requested-With': 'shop-zone' };
const cookiesOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]);

describe('catalog, search, serviceability and admin', () => {
  beforeAll(startDb);
  afterAll(stopDb);
  beforeEach(clearDb);

  it('returns home sections, suggestions, filters and facets', async () => {
    const cat = await Category.create({
      name: 'Electronics',
      slug: 'electronics',
      subcategories: [{ slug: 'smartphones', name: 'Smartphones' }],
      sortOrder: 1,
    });
    const phone = await Product.create({
      title: 'Apple iPhone 13 Pro',
      slug: 'apple-iphone-13-pro',
      description: 'A powerful smartphone with a great camera.',
      price: 9990000,
      compareAtPrice: 11990000,
      discountPercent: 17,
      gstRate: 18,
      brand: 'Apple',
      category: cat._id,
      subcategory: 'smartphones',
      variants: [{ sku: 'IP13-128', size: '128GB', stock: 10 }],
      images: ['/images/products/placeholder/01.webp'],
      isFeatured: true,
      isTrending: true,
      isBestseller: true,
      isNewArrival: true,
      totalStock: 10,
      soldCount: 40,
      ratingAverage: 4.6,
      ratingCount: 120,
    });
    await Product.create({
      title: 'Budget Phone',
      slug: 'budget-phone',
      description: 'An affordable everyday smartphone.',
      price: 1499000,
      gstRate: 18,
      brand: 'Realme',
      category: cat._id,
      subcategory: 'smartphones',
      variants: [{ sku: 'BP-1', stock: 0 }],
      images: ['/images/products/placeholder/02.webp'],
      totalStock: 0,
      discountPercent: 0,
    });

    const home = await request(app).get('/api/home');
    expect(home.status).toBe(200);
    expect(home.body.data.categories).toHaveLength(1);
    expect(home.body.data.featured[0].title).toBe('Apple iPhone 13 Pro');
    expect(home.body.data.under999.length).toBeGreaterThanOrEqual(0);
    expect(home.body.data.brands[0].name).toBeTruthy();

    const search = await request(app).get('/api/products?q=iphone&category=electronics&subcategory=smartphones&inStock=true&sort=price_desc');
    expect(search.status).toBe(200);
    expect(search.body.data).toHaveLength(1);
    expect(search.body.meta.total).toBe(1);

    const filtered = await request(app).get('/api/products?category=electronics&minPrice=100000&maxPrice=10000000&rating=4&discount=10');
    expect(filtered.body.data).toHaveLength(1);

    const outOfStock = await request(app).get('/api/products?category=electronics&inStock=false');
    expect(outOfStock.body.data).toHaveLength(1);
    expect(outOfStock.body.data[0].title).toBe('Budget Phone');

    const suggest = await request(app).get('/api/products/suggest?q=iph');
    expect(suggest.status).toBe(200);
    expect(suggest.body.data[0].slug).toBe('apple-iphone-13-pro');

    const facets = await request(app).get('/api/products/facets?category=electronics');
    expect(facets.body.data.brands.length).toBe(2);
    expect(facets.body.data.subcategories[0]).toMatchObject({ slug: 'smartphones', name: 'Smartphones', count: 2 });
    expect(facets.body.data.price.min).toBe(1499000);

    const detail = await request(app).get('/api/products/apple-iphone-13-pro');
    expect(detail.status).toBe(200);
    expect(detail.body.data.product.gstRate).toBe(18);
    expect(detail.body.data.related).toHaveLength(1);

    void phone;
  });

  it('checks Indian PIN codes and estimates delivery', async () => {
    const ok = await request(app).get('/api/shipping/serviceability/600018');
    expect(ok.status).toBe(200);
    expect(ok.body.data.serviceable).toBe(true);
    expect(ok.body.data.city).toBe('Chennai');
    expect(ok.body.data.state).toBe('Tamil Nadu');
    expect(ok.body.data.eta.standard).toMatch(/business days/);
    const bad = await request(app).get('/api/shipping/serviceability/012345');
    expect(bad.status).toBe(400);
  });

  it('authorises admin routes from the database role, not just the token', async () => {
    const password = 'AdminPass123';
    const admin = await User.create({ name: 'Admin', email: 'admin@test.in', passwordHash: await bcrypt.hash(password, 10), role: 'admin', emailVerified: true });
    const login = await request(app).post('/api/auth/login').set(H).send({ email: admin.email, password });
    const adminCookies = cookiesOf(login);
    expect((await request(app).get('/api/admin/stats').set('Cookie', adminCookies)).status).toBe(200);

    const cust = await User.create({ name: 'Customer', email: 'cust@test.in', passwordHash: await bcrypt.hash(password, 10), role: 'customer', emailVerified: true });
    const custLogin = await request(app).post('/api/auth/login').set(H).send({ email: cust.email, password });
    const custCookies = cookiesOf(custLogin);
    expect((await request(app).get('/api/admin/stats').set('Cookie', custCookies)).status).toBe(403);
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);

    // Disabling the admin takes effect immediately even though their access token is still valid.
    await User.updateOne({ _id: admin._id }, { isActive: false });
    expect((await request(app).get('/api/admin/stats').set('Cookie', adminCookies)).status).toBe(401);
    void cust;
  });

  it('lets admins create, update and delete products with Indian GST metadata', async () => {
    const password = 'AdminPass123';
    const admin = await User.create({ name: 'Admin', email: 'admin@test.in', passwordHash: await bcrypt.hash(password, 10), role: 'admin', emailVerified: true });
    const adminCookies = cookiesOf(await request(app).post('/api/auth/login').set(H).send({ email: admin.email, password }));
    const cat = await Category.create({ name: 'Beauty', slug: 'beauty' });
    const body = {
      title: 'Test Face Serum',
      description: 'A hydrating face serum for daily use.',
      price: 79900,
      compareAtPrice: 99900,
      images: ['/images/products/test/01.webp'],
      category: String(cat._id),
      brand: 'Rasa',
      variants: [{ sku: 'SERUM-30', size: '30ml', stock: 12 }],
      specs: [{ label: 'Skin type', value: 'All' }],
      gstRate: 18,
      hsnCode: '3304',
      returnDays: 7,
      isTrending: true,
    };
    const created = await request(app).post('/api/admin/products').set(H).set('Cookie', adminCookies).send(body);
    expect(created.status).toBe(201);
    expect(created.body.data.gstRate).toBe(18);
    expect(created.body.data.discountPercent).toBe(20);
    expect(created.body.data.totalStock).toBe(12);

    const updated = await request(app)
      .put(`/api/admin/products/${created.body.data._id}`)
      .set(H)
      .set('Cookie', adminCookies)
      .send({ ...body, price: 74900, variants: [{ sku: 'SERUM-30', size: '30ml', stock: 9 }] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.totalStock).toBe(9);

    const list = await request(app).get('/api/admin/products?q=serum').set('Cookie', adminCookies);
    expect(list.body.data).toHaveLength(1);
    const del = await request(app).delete(`/api/admin/products/${created.body.data._id}`).set(H).set('Cookie', adminCookies);
    expect(del.status).toBe(200);
    void makeProduct;
  });
});
