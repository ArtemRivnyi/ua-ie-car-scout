import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import ToyotaQuickFilter  from './components/ToyotaQuickFilter';
import SearchBar          from './components/SearchBar';
import ListingCard        from './components/ListingCard';
import ImportCalculator   from './components/ImportCalculator';
import PriceStats         from './components/PriceStats';
import IrishMarketPanel   from './components/IrishMarketPanel';
import i18n               from './i18n';

const PAGE_SIZE = 24;

export default function App() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState('search');
  const [selectedPreset, setSelectedPreset] = useState(null);

  // Search results
  const [listings,          setListings]          = useState([]);
  const [stats,             setStats]             = useState(null);
  const [externalUaListings,setExternalUaListings] = useState([]);
  const [externalIeData,    setExternalIeData]     = useState({ listings: [], stats: null });
  const [searchStatus,      setSearchStatus]       = useState({});
  const [ieMarket,          setIeMarket]           = useState(null);

  // Pagination
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Favourites (persisted)
  const [favourites, setFavourites] = useState(() => {
    try { return JSON.parse(localStorage.getItem('carscout_favs') || '[]'); }
    catch { return []; }
  });

  // Calc modal
  const [calcListing, setCalcListing] = useState(null);

  useEffect(() => {
    localStorage.setItem('carscout_favs', JSON.stringify(favourites));
  }, [favourites]);

  const handleSave = useCallback((listing) => {
    setFavourites(prev => {
      const exists = prev.find(f => f.id === listing.id);
      return exists ? prev.filter(f => f.id !== listing.id) : [...prev, listing];
    });
  }, []);

  const savedIds = favourites.map(f => f.id);

  // Reset pagination on new search
  const handleNewListings = useCallback((l) => {
    setListings(l);
    setVisibleCount(PAGE_SIZE);
  }, []);
  const handleNewExternalUa = useCallback((l) => {
    setExternalUaListings(l);
    setVisibleCount(PAGE_SIZE);
  }, []);

  const toggleLanguage = () =>
    i18n.changeLanguage(i18n.language === 'en' ? 'ru' : 'en');

  // All UA results combined (AUTO.RIA + scrapers)
  const allUa = useMemo(() => [...listings, ...externalUaListings], [listings, externalUaListings]);
  // IE results
  const allIe = useMemo(() => externalIeData?.listings || [], [externalIeData]);
  // Combined for display
  const allResults = useMemo(() => [...allUa, ...allIe], [allUa, allIe]);
  const totalFound = allResults.length;

  return (
    <>
      {/* ══════════ NAVBAR ══════════ */}
      <nav className="navbar" role="navigation">
        <div className="container">
          <div className="navbar__inner">
            <a href="#" onClick={e => { e.preventDefault(); setActiveTab('search'); }} className="navbar__logo">
              <img src="/assets/icons/car_scout_logo.png" alt="Car Scout" className="navbar__logo-icon"
                style={{ width: 46, height: 46, objectFit: 'contain' }} />
              <div className="navbar__logo-text">
                <span className="navbar__logo-title">
                  <span style={{fontSize:10,fontWeight:600,color:'var(--color-ua)',marginRight:2}}>UA</span>
                  Car Scout
                  <span style={{fontSize:10,fontWeight:600,color:'var(--color-ie)',marginLeft:2}}>IE</span>
                </span>
                <span className="navbar__logo-sub">{t('app.tagline')}</span>
              </div>
            </a>

            <nav className="navbar__nav">
              {[['search',t('nav.search')],['calc',t('nav.calculator')],['favs',`${t('nav.favourites')}${favourites.length ? ` (${favourites.length})` : ''}`]].map(([tab, label]) => (
                <button key={tab} onClick={() => setActiveTab(tab)}
                  className={`navbar__nav-item ${activeTab===tab?'active':''}`}
                  style={{background:'none',border:'none',fontFamily:'inherit',cursor:'pointer'}}>
                  {label}
                </button>
              ))}
            </nav>

            <div className="navbar__actions">
              <button onClick={toggleLanguage} className="lang-badge" aria-label={t('app.switchLanguage')}>
                {i18n.language === 'en' ? 'EN 🇮🇪' : 'RU 🇺🇦'}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* ══════════ MAIN ══════════ */}
      <main className="page-content">
        <div className="container">

          {/* ── SEARCH TAB ── */}
          {activeTab === 'search' && (
            <section className="search-section">
              <div className="hero-route">
                <img src="/assets/icons/flag_ukraine.png" alt="UA"
                  style={{width:24,height:24,verticalAlign:'middle',marginRight:6}} /> {t('app.ukraine')}
                <span className="arrow">→</span>
                <img src="/assets/icons/flag_ireland.png" alt="IE"
                  style={{width:24,height:24,verticalAlign:'middle',margin:'0 6px'}} /> {t('app.ireland')}
              </div>
              <h1 className="search-section__title">{t('app.heroTitle')}</h1>
              <p className="search-section__sub">{t('app.heroSub')}</p>

              <div className="alert alert--info" style={{marginBottom:'var(--space-4)', fontSize:'var(--text-xs)', textAlign:'left', border:'1px solid rgba(59, 130, 246, 0.3)'}}>
                <p><strong>{t('search.liveNoteTitle')}</strong> {t('search.liveNote')}</p>
              </div>

              <ToyotaQuickFilter onSelect={setSelectedPreset} selected={selectedPreset?.id} />

              {/* Status banners */}
              {searchStatus.type && !['finish','error'].includes(searchStatus.type) && (
                <div className="alert alert--info" style={{marginBottom:'var(--space-4)'}}>
                  <p style={{fontSize:'var(--text-sm)',textAlign:'center'}}>
                    {t('search.scraping')}
                  </p>
                </div>
              )}
              {searchStatus.type === 'error' && (
                <div className="alert alert--warning" style={{marginBottom:'var(--space-4)'}}>
                  <p style={{fontSize:'var(--text-sm)'}}>⚠️ {searchStatus.message}</p>
                </div>
              )}

              <SearchBar
                preset={selectedPreset}
                onResults={handleNewListings}
                onStats={setStats}
                onExternalUaResults={handleNewExternalUa}
                onExternalIeResults={setExternalIeData}
                onSearchStatusChange={setSearchStatus}
              />

              {/* UA Price Stats — show when we have UA data */}
              {(stats || allUa.length > 0) && (
                <div style={{marginTop:'var(--space-6)'}}>
                  <PriceStats
                    stats={stats}
                    listings={listings}
                    externalListings={externalUaListings}
                  />
                </div>
              )}
              
              {/* No results state */}
              {searchStatus.type === 'finish' && allUa.length === 0 && allIe.length === 0 && (
                <div className="alert alert--warning" style={{marginTop:'var(--space-4)'}}>
                  <div>
                    <strong>{searchStatus.failed?.length ? t('search.failedTitle') : t('search.noResultsTitle')}</strong>
                    <p>
                      {searchStatus.failed?.length
                        ? t('search.failed', { sources: searchStatus.failed.map(id => t(`sources.${id}`)).join(', ') })
                        : t('search.noResults')}
                    </p>
                  </div>
                </div>
              )}

              {/* IE Market Panel — show when we have IE data */}
              {(externalIeData?.stats || allIe.length > 0) && (
                <div style={{marginTop:'var(--space-6)'}}>
                  <IrishMarketPanel
                    irishData={externalIeData}
                    uaStats={stats}
                    modelName={selectedPreset ? `${selectedPreset.make} ${selectedPreset.searchTerms?.[0]||''}` : ''}
                    onChange={setIeMarket}
                  />
                </div>
              )}

              {/* Results */}
              {totalFound > 0 && (
                <div style={{marginTop:'var(--space-6)'}}>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'var(--space-4)'}}>
                    <h3 style={{fontSize:'var(--text-lg)',fontWeight:'var(--weight-semibold)',margin:0}}>
                      {t('search.found', { count: totalFound })}
                    </h3>
                    <span style={{fontSize:'var(--text-sm)',color:'var(--color-text-muted)'}}>
                      {t('search.showing', { shown: Math.min(visibleCount, totalFound), total: totalFound })}
                    </span>
                  </div>

                  <div className="results-grid" role="list">
                    {allResults.slice(0, visibleCount).map(l => (
                      <ListingCard
                        key={l.id}
                        listing={l}
                        onSave={handleSave}
                        onCalc={() => setCalcListing(l)}
                        saved={savedIds.includes(l.id)}
                        ieMarketAvg={ieMarket?.avg || ieMarket?.median}
                      />
                    ))}
                  </div>

                  {/* Load More button */}
                  {visibleCount < totalFound && (
                    <div style={{textAlign:'center',marginTop:'var(--space-8)'}}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => setVisibleCount(v => v + PAGE_SIZE)}
                        style={{minWidth:200}}
                      >
                        {t('search.loadMore', { count: totalFound - visibleCount })}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* ── CALC TAB ── */}
          {activeTab === 'calc' && (
            <ImportCalculator ieMarketAvg={ieMarket?.avg || ieMarket?.median} />
          )}

          {/* ── FAVOURITES TAB ── */}
          {activeTab === 'favs' && (
            <section className="fav-section">
              <div className="fav-header">
                <div>
                  <h1 className="fav-title">{t('favourites.title')}</h1>
                  <p className="fav-sub">{t('favourites.sub')}</p>
                </div>
                {favourites.length > 0 && (
                  <div style={{display:'flex',gap:'var(--space-3)'}}>
                    <button onClick={() => window.print()} className="btn btn-secondary">
                      {t('favourites.print')}
                    </button>
                    <button onClick={() => setFavourites([])} className="btn btn-ghost"
                      style={{color:'var(--color-danger)'}}>
                      {t('favourites.clearAll')}
                    </button>
                  </div>
                )}
              </div>

              {favourites.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state__icon">
                    <img src="/assets/icons/heart_empty_icon.png" alt="" style={{width:64,height:64,margin:'0 auto'}}/>
                  </div>
                  <h2 className="empty-state__title">{t('favourites.empty')}</h2>
                  <p className="empty-state__text">{t('favourites.emptyText')}</p>
                  <button onClick={() => setActiveTab('search')} className="btn btn-primary"
                    style={{marginTop:'var(--space-4)'}}>{t('favourites.goToSearch')}</button>
                </div>
              ) : (
                <>
                  <div className="results-grid" role="list">
                    {favourites.map(l => (
                      <ListingCard
                        key={l.id}
                        listing={l}
                        onSave={handleSave}
                        onCalc={() => setCalcListing(l)}
                        saved={true}
                        ieMarketAvg={ieMarket?.avg || ieMarket?.median}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

        </div>
      </main>

      {/* ── CALC MODAL ── */}
      {calcListing && (
        <div
          style={{position:'fixed',inset:0,background:'rgba(0,0,0,.65)',backdropFilter:'blur(4px)',
            display:'flex',alignItems:'center',justifyContent:'center',zIndex:1000,padding:'1rem'}}
          onClick={e => { if(e.target===e.currentTarget) setCalcListing(null); }}
        >
          <div style={{maxWidth:640,width:'100%',maxHeight:'90vh',overflowY:'auto',
            background:'var(--color-bg-surface)',borderRadius:'var(--radius-2xl)'}}>
            <ImportCalculator
              initialPrice={calcListing.priceEur}
              initialYear={calcListing.year}
              ieMarketAvg={ieMarket?.avg || ieMarket?.median}
              onClose={() => setCalcListing(null)}
            />
          </div>
        </div>
      )}

      {/* ══════════ FOOTER ══════════ */}
      <footer className="footer">
        <div className="container">
          <div className="footer__inner">
            <p className="footer__disclaimer">
              {t('footer.disclaimer')}
            </p>
            <p className="footer__credit" style={{display:'flex',alignItems:'center'}}>
              {t('footer.madeBy')}
              <img src="/assets/icons/clover_footer_icon.png" alt="☘"
                style={{width:16,height:16,verticalAlign:'middle',marginLeft:4}} />
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
