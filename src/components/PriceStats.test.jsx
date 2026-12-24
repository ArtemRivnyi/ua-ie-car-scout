import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import PriceStats from './PriceStats';
import '../i18n';
import React from 'react';

// Recharts components rely on ResizeObserver which isn't in jsdom by default
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe('PriceStats Component', () => {
  it('renders nothing when no stats provided', () => {
    const { container } = render(<PriceStats stats={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders metrics correctly with provided stats', () => {
    const mockStats = {
      count: 10,
      min: 1000,
      max: 5000,
      median: 3000,
      avgFiltered: 3100,
      avg: 3000,
      outliers: [10000]
    };

    render(<PriceStats stats={mockStats} title="Test Market Stats" />);
    
    expect(screen.getByText('Test Market Stats')).toBeInTheDocument();
    expect(screen.getByText(/Listings analysed: 10/)).toBeInTheDocument();
    expect(screen.getByText(/left out of the average: 1/)).toBeInTheDocument();
    
    expect(screen.getByText(/€\s*1[\s,\xA0]*000/)).toBeInTheDocument(); // Min
    expect(screen.getByText(/€\s*3[\s,\xA0]*000/)).toBeInTheDocument(); // Median
    expect(screen.getByText(/€\s*3[\s,\xA0]*100/)).toBeInTheDocument(); // AvgFiltered
    expect(screen.getByText(/€\s*5[\s,\xA0]*000/)).toBeInTheDocument(); // Max
  });

  it('calculates stats dynamically if listings are provided instead of precomputed stats', () => {
    const listings = [
      { priceEur: 1000 },
      { priceEur: 2000 },
      { priceEur: 3000 },
    ];
    render(<PriceStats listings={listings} title="Dynamic Stats" />);
    
    expect(screen.getByText('Dynamic Stats')).toBeInTheDocument();
    expect(screen.getByText(/Listings analysed: 3/)).toBeInTheDocument();
    expect(screen.getByText(/€\s*1[\s,\xA0]*000/)).toBeInTheDocument(); // Min
    expect(screen.getAllByText(/€\s*2[\s,\xA0]*000/)).toHaveLength(2); // Median and Avg are both 2000
    expect(screen.getByText(/€\s*3[\s,\xA0]*000/)).toBeInTheDocument(); // Max
  });
});
