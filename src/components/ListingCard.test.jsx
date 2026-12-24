import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import ListingCard from './ListingCard';
import '../i18n';
import React from 'react';

describe('ListingCard Component', () => {
  const mockListing = {
    make: 'Toyota',
    model: 'Corolla',
    year: 2010,
    priceEur: 5000,
    source: 'RST',
    sourceUrl: 'http://example.com',
    photos: []
  };

  it('renders listing basic info correctly', () => {
    render(<ListingCard listing={mockListing} onSave={() => {}} onCalc={() => {}} />);
    
    expect(screen.getByText(/Toyota Corolla/)).toBeInTheDocument();
    expect(screen.getByText(/€\s*5[\s,\xA0]*000/)).toBeInTheDocument();
    expect(screen.getAllByText(/2010/)).toHaveLength(2); // In title and in meta
    expect(screen.getByText('RST')).toBeInTheDocument();
  });

  it('displays landed cost when price is > 0', () => {
    render(<ListingCard listing={mockListing} onSave={() => {}} onCalc={() => {}} />);
    expect(screen.getByText(/with import:/)).toBeInTheDocument();
  });

  it('displays profitability badge if ieMarketAvg is provided', () => {
    render(<ListingCard listing={mockListing} ieMarketAvg={15000} onSave={() => {}} onCalc={() => {}} />);
    expect(screen.getByText(/Saves €/)).toBeInTheDocument();
  });

  it('adds no import cost to cars that are already in Ireland', () => {
    render(<ListingCard listing={{ ...mockListing, source: 'DoneDeal' }} ieMarketAvg={15000} onSave={() => {}} onCalc={() => {}} />);
    expect(screen.queryByText(/with import:/)).not.toBeInTheDocument();
    expect(screen.queryByText('Calc')).not.toBeInTheDocument();
  });

  it('calls onCalc when Calc button is clicked', () => {
    const handleCalc = vi.fn();
    render(<ListingCard listing={mockListing} onSave={() => {}} onCalc={handleCalc} />);
    const calcBtn = screen.getByText('Calc');
    calcBtn.click();
    expect(handleCalc).toHaveBeenCalledWith(mockListing);
  });
});
