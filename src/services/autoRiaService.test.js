import { describe, it, expect } from 'vitest';
import { normalizeAutoRiaListing } from './autoRiaService';

// Shape of a real AUTO.RIA answer, shortened
const raw = {
  USD: 2000,
  markName: 'Toyota',
  modelName: 'Camry',
  linkToView: '/auto_toyota_camry_40828803.html',
  locationCityName: 'Одеса',
  autoData: { autoId: 40828803, year: 1990, raceInt: 323 },
  photoData: { seoLinkF: 'https://cdn2.riastatic.com/photo.jpg' },
};

describe('normalizeAutoRiaListing', () => {
  it('reads the year, mileage, city and link from an AUTO.RIA ad', () => {
    expect(normalizeAutoRiaListing(raw, 0.9)).toMatchObject({
      id: 'autoria_40828803',
      sourceUrl: 'https://auto.ria.com/auto_toyota_camry_40828803.html',
      year: 1990,
      mileageKm: 323000,
      location: 'Одеса',
      priceEur: 1800,
      photos: ['https://cdn2.riastatic.com/photo.jpg'],
    });
  });

  it('builds a link from the ad number when AUTO.RIA gives none', () => {
    const { linkToView, ...withoutLink } = raw;
    expect(normalizeAutoRiaListing(withoutLink, 0.9).sourceUrl).toBe('https://auto.ria.com/auto_40828803.html');
  });
});
