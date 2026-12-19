/**
 * Local editorial photography used across the storefront.
 * Sources and licences are listed in public/images/editorial/CREDITS.md.
 */
export const HERO_PHOTO = '/images/editorial/hero-shopping.jpg';
export const NEWSLETTER_PHOTO = '/images/editorial/newsletter-gifts.jpg';
export const AUTH_PHOTO = '/images/editorial/auth-editorial.jpg';

export const CATEGORY_PHOTOS: Record<string, string> = {
  fashion: '/images/editorial/category-fashion.jpg',
  electronics: '/images/editorial/category-electronics.jpg',
  beauty: '/images/editorial/category-beauty.jpg',
  'home-living': '/images/editorial/category-home-living.jpg',
  footwear: '/images/editorial/category-footwear.jpg',
  accessories: '/images/editorial/category-accessories.jpg',
  sports: '/images/editorial/category-sports.jpg',
  lifestyle: '/images/editorial/category-lifestyle.jpg',
};

export const INFO_PHOTOS: Record<string, string> = {
  shipping: '/images/editorial/info-shipping.jpg',
  returns: '/images/editorial/info-returns.jpg',
  about: '/images/editorial/info-about.jpg',
  privacy: '/images/editorial/info-privacy.jpg',
};

export const EDIT_STORIES = [
  {
    index: '01',
    kicker: 'Festive',
    title: 'The Festive Edit',
    text: 'Handloom, occasion wear and gold-toned accents for the season.',
    image: '/images/editorial/edit-festive.jpg',
    to: '/shop?category=fashion',
    cta: 'Shop festive picks',
  },
  {
    index: '02',
    kicker: 'Work & tech',
    title: 'The Desk Edit',
    text: 'Laptops, headphones and accessories for clearer workdays.',
    image: '/images/editorial/edit-tech.jpg',
    to: '/shop?category=electronics',
    cta: 'Shop tech picks',
  },
  {
    index: '03',
    kicker: 'Home',
    title: 'The Home Edit',
    text: 'Warm corners, cookware and small comforts worth owning.',
    image: '/images/editorial/edit-home.jpg',
    to: '/shop?category=home-living',
    cta: 'Shop home picks',
  },
] as const;
