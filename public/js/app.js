/**
 * Al Huda Real Estate - Main Client Application Logic
 * Specialized for Sheikh Zayed City, Egypt | Currency: EGP
 */

// State Management
const state = {
  properties: [],
  filteredProperties: [],
  wishlist: JSON.parse(localStorage.getItem('alhuda_wishlist') || '[]'),
  compareList: JSON.parse(localStorage.getItem('alhuda_compare') || '[]'),
  selectedProperty: null,
  selectedPropertyMedia: [],
  activeGalleryIndex: 0,
  filters: {
    search: '',
    status: 'all',
    district: 'all',
    type: 'all',
    minPrice: '',
    maxPrice: '',
    bedrooms: 'all',
    amenity: 'all'
  }
};

// ==========================================================================
// Media Helpers (Images & Videos)
// ==========================================================================
const VIDEO_FILE_EXTENSIONS = ['.mp4', '.mov', '.webm', '.avi', '.mkv'];

// Detects whether a given media URL is a video based on its file extension
function isVideoUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  return VIDEO_FILE_EXTENSIONS.some(ext => clean.endsWith(ext));
}

// Combines a property's images[] and videos[] into a single ordered media list
function getPropertyMedia(prop) {
  const images = Array.isArray(prop?.images) ? prop.images.filter(Boolean) : [];
  const videos = Array.isArray(prop?.videos) ? prop.videos.filter(Boolean) : [];
  const combined = [...images, ...videos];
  return combined.length > 0 ? combined : ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c'];
}

// Returns the best thumbnail URL for a property card (prefers an actual image over a video)
function getPropertyThumbnail(prop) {
  const media = getPropertyMedia(prop);
  const firstImage = media.find(url => !isVideoUrl(url));
  return firstImage || media[0];
}

// Renders either an <img> or <video> into the gallery's main media container
function renderGalleryMainMedia(url) {
  const container = document.getElementById('galleryMainMedia');
  if (!container || !url) return;
  if (isVideoUrl(url)) {
    container.innerHTML = `<video src="${url}" style="width:100%;height:100%;object-fit:cover;" controls playsinline preload="metadata"></video>`;
  } else {
    container.innerHTML = `<img src="${url}" alt="Property View" style="width:100%;height:100%;object-fit:cover;" />`;
  }
}

// ==========================================================================
// Initialization
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initEventListeners();
  fetchProperties();
  updateWishlistUI();
  updateCompareUI();
  initMortgageCalculator();
  initHeaderScroll();
});

// Listen to language changes from i18n
window.addEventListener('alhuda_language_changed', () => {
  renderProperties();
  if (state.selectedProperty) {
    updateModalContent(state.selectedProperty);
  }
  updateWishlistUI();
  updateCompareUI();
  calculateMortgage();
});

// ==========================================================================
// API Calls & Data Fetching
// ==========================================================================
async function fetchProperties() {
  const container = document.getElementById('propertiesGrid');
  if (container) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 4rem;">
        <i class="fas fa-spinner fa-spin" style="font-size: 2.5rem; color: var(--gold-primary);"></i>
        <p style="margin-top: 1rem; color: var(--text-secondary);">${t('loading')}</p>
      </div>
    `;
  }

  try {
    const params = new URLSearchParams();
    if (state.filters.search) params.append('search', state.filters.search);
    if (state.filters.status !== 'all') params.append('status', state.filters.status);
    if (state.filters.district !== 'all') params.append('district', state.filters.district);
    if (state.filters.type !== 'all') params.append('type', state.filters.type);
    if (state.filters.minPrice) params.append('minPrice', state.filters.minPrice);
    if (state.filters.maxPrice) params.append('maxPrice', state.filters.maxPrice);
    if (state.filters.bedrooms !== 'all') params.append('bedrooms', state.filters.bedrooms);
    if (state.filters.amenity !== 'all') params.append('amenity', state.filters.amenity);

    const res = await fetch(`/api/properties?${params.toString()}`);
    const json = await res.json();

    if (json.success) {
      state.properties = json.data;
      state.filteredProperties = json.data;
      renderProperties();
      renderFeaturedProperties();
    }
  } catch (err) {
    console.error('Failed to fetch properties:', err);
    if (container) {
      container.innerHTML = `<p style="text-align: center; color: var(--danger);">Failed to load properties. Please refresh.</p>`;
    }
  }
}

// ==========================================================================
// Property Rendering (Grid & Featured with Full Card Clickability)
// ==========================================================================
function renderProperties() {
  const container = document.getElementById('propertiesGrid');
  const countEl = document.getElementById('resultsCount');

  if (!container) return;

  if (countEl) {
    countEl.innerHTML = t('filter_results_count', { count: `<strong>${state.filteredProperties.length}</strong>` });
  }

  if (state.filteredProperties.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 4rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px solid var(--gold-border);">
        <i class="fas fa-search" style="font-size: 3rem; color: var(--gold-primary); margin-bottom: 1rem; opacity: 0.5;"></i>
        <h3 style="font-size: 1.3rem; margin-bottom: 0.5rem;">${t('filter_no_results')}</h3>
        <button class="btn-luxury" style="margin-top: 1rem;" onclick="resetFilters()">${t('btn_reset_filters')}</button>
      </div>
    `;
    return;
  }

  container.innerHTML = state.filteredProperties.map(prop => createPropertyCardHTML(prop)).join('');
}

function renderFeaturedProperties() {
  const featuredContainer = document.getElementById('featuredGrid');
  if (!featuredContainer) return;

  const featured = state.properties.filter(p => p.featured);
  featuredContainer.innerHTML = featured.slice(0, 3).map(prop => createPropertyCardHTML(prop)).join('');
}

function createPropertyCardHTML(prop) {
  const isWishlisted = state.wishlist.includes(prop.id);
  const isCompared = state.compareList.includes(prop.id);
  const title = getPropText(prop.title);
  const desc = getPropText(prop.description);
  const district = getPropText(prop.location?.district);
  const badgeText = getPropText(prop.badge);

  // Status Class and Label
  let statusClass = 'badge-sale';
  let statusLabel = t('status_for_sale');
  if (prop.status === 'for-rent') {
    statusClass = 'badge-rent';
    statusLabel = t('status_for_rent');
  } else if (prop.status === 'furnished-rent') {
    statusClass = 'badge-gold';
    statusLabel = t('status_furnished_rent');
  }

  const mainMedia = getPropertyThumbnail(prop);
  const mainIsVideo = isVideoUrl(mainMedia);
  const mediaCount = (prop.images?.length || 0) + (prop.videos?.length || 0);

  const cleanPhone = '201000009999';
  const whatsappMsg = encodeURIComponent(
    currentLang === 'ar'
      ? `مرحباً شركة عقارات الهدى بالشيخ زايد، أود الاستفسار عن تفاصيل العقار: ${title} (كود: ${prop.id}) المعروض بسعر ${formatPrice(prop.price)}.`
      : `Hello Al Huda Real Estate Zayed, I would like to inquire about: ${title} (Ref: ${prop.id}) listed at ${formatPrice(prop.price)}.`
  );

  return `
    <div class="property-card" data-id="${prop.id}" onclick="openPropertyModal('${prop.id}')" style="cursor: pointer;">
      <div class="card-media-wrapper">
        ${mainIsVideo
          ? `<video src="${mainMedia}" class="card-image" muted loop playsinline preload="metadata"></video>
             <div class="card-video-badge"><i class="fas fa-play-circle"></i></div>`
          : `<img src="${mainMedia}" alt="${title}" class="card-image" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1600585154340-be6161a56a0c'" />`}
        <div class="card-media-overlay"></div>
        
        <!-- Media Count Badge -->
        <div class="card-media-counter">
          <i class="${mainIsVideo ? 'fas fa-video' : 'fas fa-camera'}"></i>
          <span>${mainIsVideo ? t('card_video_tour') : t('card_photos_count', { count: mediaCount || 1 })}</span>
        </div>

        <!-- Top Overlay Bar: Badges on one side, Wishlist on opposite side (Never Collides) -->
        <div class="card-top-bar">
          <div class="card-top-badges">
            <span class="badge-tag ${statusClass}">${statusLabel}</span>
            ${badgeText ? `<span class="badge-tag badge-gold">${badgeText}</span>` : ''}
          </div>
          <button class="card-wishlist-toggle ${isWishlisted ? 'active' : ''}" 
                  onclick="toggleWishlist('${prop.id}', event)" 
                  title="${isWishlisted ? t('btn_remove_from_wishlist') : t('btn_add_to_wishlist')}"
                  aria-label="${isWishlisted ? t('btn_remove_from_wishlist') : t('btn_add_to_wishlist')}">
            <i class="${isWishlisted ? 'fas' : 'far'} fa-heart"></i>
          </button>
        </div>

        <!-- Bottom Overlay Bar: Price on one side, Compare on opposite side (Never Collides) -->
        <div class="card-bottom-bar">
          <div class="card-price-tag">
            <div class="card-price-amount">${formatPrice(prop.price)}</div>
          </div>
          <button class="card-compare-toggle ${isCompared ? 'active' : ''}" 
                  onclick="toggleCompare('${prop.id}', event)" 
                  title="${isCompared ? t('btn_remove_from_compare') : t('btn_add_to_compare')}"
                  aria-label="${isCompared ? t('btn_remove_from_compare') : t('btn_add_to_compare')}">
            <i class="fas fa-balance-scale"></i>
            <span>${t('card_compare_short') || 'مقارنة'}</span>
          </button>
        </div>
      </div>

      <div class="card-body">
        <div class="card-location">
          <i class="fas fa-map-marker-alt"></i>
          <span>${district} • ${t('brand_name')}</span>
        </div>

        <h3 class="card-title" title="${title}">${title}</h3>
        <p class="card-description">${desc}</p>

        <div class="card-specs-grid">
          <div class="spec-item" title="${t('spec_bedrooms')}">
            <i class="fas fa-bed"></i>
            <span>${prop.specs?.bedrooms || 0} ${t('spec_bedrooms')}</span>
          </div>
          <div class="spec-item" title="${t('spec_bathrooms')}">
            <i class="fas fa-bath"></i>
            <span>${prop.specs?.bathrooms || 0} ${t('spec_bathrooms')}</span>
          </div>
          <div class="spec-item" title="${t('spec_area')}">
            <i class="fas fa-vector-square"></i>
            <span>${prop.specs?.area_sqm || 0} ${t('spec_sqm')}</span>
          </div>
        </div>

        <!-- Ultra-Luxury Action Row with Mobile Quick Actions -->
        <div class="card-actions-row">
          <button class="btn-luxury card-btn-main" onclick="event.stopPropagation(); openPropertyModal('${prop.id}')">
            <i class="fas fa-eye"></i> <span>${t('btn_view_details')}</span>
          </button>
          
          <button class="btn-outline-gold card-btn-viewing" onclick="event.stopPropagation(); openViewingModal('${prop.id}')" title="${t('btn_request_viewing')}" aria-label="${t('btn_request_viewing')}">
            <i class="fas fa-calendar-check"></i>
          </button>

          <a href="https://wa.me/${cleanPhone}?text=${whatsappMsg}" 
             target="_blank" 
             class="card-quick-btn whatsapp" 
             onclick="event.stopPropagation();" 
             title="${t('btn_whatsapp')}" 
             aria-label="WhatsApp">
            <i class="fab fa-whatsapp"></i>
          </a>

          <a href="tel:+${cleanPhone}" 
             class="card-quick-btn phone" 
             onclick="event.stopPropagation();" 
             title="${t('btn_call_agent')}" 
             aria-label="Call Agent">
            <i class="fas fa-phone-alt"></i>
          </a>
        </div>
      </div>
    </div>
  `;
}

// ==========================================================================
// Filter Handlers
// ==========================================================================
function initEventListeners() {
  // Purpose tabs (All, For Sale, Regular Rent, Furnished Rent)
  document.querySelectorAll('.filter-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.filters.status = btn.dataset.status;
      fetchProperties();
    });
  });

  // Search input with debounce
  const searchInput = document.getElementById('filterSearch');
  if (searchInput) {
    let timeout = null;
    searchInput.addEventListener('input', (e) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        state.filters.search = e.target.value;
        fetchProperties();
      }, 350);
    });
  }

  // Compound / District Select Filter
  const citySelect = document.getElementById('filterCity');
  if (citySelect) {
    citySelect.addEventListener('change', (e) => {
      state.filters.district = e.target.value;
      document.querySelectorAll('.compound-pill').forEach(p => {
        p.classList.toggle('active', p.dataset.district === e.target.value);
      });
      fetchProperties();
    });
  }

  // Mobile Sheikh Zayed Quick Compound Filter Pills
  document.querySelectorAll('.compound-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.compound-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const dist = pill.dataset.district;
      state.filters.district = dist;
      if (citySelect) citySelect.value = dist;
      fetchProperties();
    });
  });

  const typeSelect = document.getElementById('filterType');
  if (typeSelect) {
    typeSelect.addEventListener('change', (e) => {
      state.filters.type = e.target.value;
      fetchProperties();
    });
  }

  // Bedrooms Select Filter (supports 2, 3, 4, 5, all)
  const bedsSelect = document.getElementById('filterBeds');
  if (bedsSelect) {
    bedsSelect.addEventListener('change', (e) => {
      state.filters.bedrooms = e.target.value;
      fetchProperties();
    });
  }

  const amenitySelect = document.getElementById('filterAmenity');
  if (amenitySelect) {
    amenitySelect.addEventListener('change', (e) => {
      state.filters.amenity = e.target.value;
      fetchProperties();
    });
  }

  // Price inputs
  const minPriceInput = document.getElementById('filterMinPrice');
  const maxPriceInput = document.getElementById('filterMaxPrice');
  if (minPriceInput) {
    minPriceInput.addEventListener('change', (e) => {
      state.filters.minPrice = e.target.value;
      fetchProperties();
    });
  }
  if (maxPriceInput) {
    maxPriceInput.addEventListener('change', (e) => {
      state.filters.maxPrice = e.target.value;
      fetchProperties();
    });
  }

  // Contact form submission
  const contactForm = document.getElementById('contactForm');
  if (contactForm) {
    contactForm.addEventListener('submit', handleContactSubmit);
  }

  // Viewing booking form submission
  const viewingForm = document.getElementById('viewingForm');
  if (viewingForm) {
    viewingForm.addEventListener('submit', handleViewingSubmit);
  }

  // Close modals on backdrop click or escape key
  document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModals();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModals();
  });
}

function resetFilters() {
  state.filters = {
    search: '',
    status: 'all',
    district: 'all',
    type: 'all',
    minPrice: '',
    maxPrice: '',
    bedrooms: 'all',
    amenity: 'all'
  };

  const searchInput = document.getElementById('filterSearch');
  if (searchInput) searchInput.value = '';
  const citySelect = document.getElementById('filterCity');
  if (citySelect) citySelect.value = 'all';
  const typeSelect = document.getElementById('filterType');
  if (typeSelect) typeSelect.value = 'all';
  const bedsSelect = document.getElementById('filterBeds');
  if (bedsSelect) bedsSelect.value = 'all';
  const amenitySelect = document.getElementById('filterAmenity');
  if (amenitySelect) amenitySelect.value = 'all';
  const minPriceInput = document.getElementById('filterMinPrice');
  if (minPriceInput) minPriceInput.value = '';
  const maxPriceInput = document.getElementById('filterMaxPrice');
  if (maxPriceInput) maxPriceInput.value = '';

  document.querySelectorAll('.filter-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.status === 'all');
  });

  document.querySelectorAll('.compound-pill').forEach(pill => {
    pill.classList.toggle('active', pill.dataset.district === 'all');
  });

  fetchProperties();
}

// ==========================================================================
// Property Details Modal & Gallery Slider
// ==========================================================================
function openPropertyModal(propId) {
  const prop = state.properties.find(p => p.id === propId);
  if (!prop) return;

  state.selectedProperty = prop;
  state.activeGalleryIndex = 0;

  updateModalContent(prop);

  const modal = document.getElementById('propertyModal');
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

function updateModalContent(prop) {
  const title = getPropText(prop.title);
  const desc = getPropText(prop.description);
  const district = getPropText(prop.location?.district);

  // Gallery (images + videos combined)
  const media = getPropertyMedia(prop);
  state.selectedPropertyMedia = media;
  if (state.activeGalleryIndex >= media.length) state.activeGalleryIndex = 0;
  renderGalleryMainMedia(media[state.activeGalleryIndex] || media[0]);

  const thumbsContainer = document.getElementById('galleryThumbs');
  if (thumbsContainer) {
    thumbsContainer.innerHTML = media.map((item, idx) => {
      const isVid = isVideoUrl(item);
      return `
      <div class="gallery-thumb ${idx === state.activeGalleryIndex ? 'active' : ''}" onclick="setGalleryImage(${idx})">
        ${isVid
          ? `<video src="${item}" muted preload="metadata"></video><div class="gallery-thumb-video-badge"><i class="fas fa-play"></i></div>`
          : `<img src="${item}" alt="Thumbnail ${idx + 1}" />`}
      </div>
    `;
    }).join('');
  }

  // Text contents
  const modalTitle = document.getElementById('modalPropTitle');
  if (modalTitle) modalTitle.textContent = title;

  const modalLocation = document.getElementById('modalPropLocation');
  if (modalLocation) modalLocation.innerHTML = `<i class="fas fa-map-marker-alt"></i> ${district} • ${t('brand_tagline')}`;

  const modalPrice = document.getElementById('modalPropPrice');
  if (modalPrice) modalPrice.textContent = formatPrice(prop.price);

  const modalDesc = document.getElementById('modalPropDesc');
  if (modalDesc) modalDesc.textContent = desc;

  // Specs
  const specsContainer = document.getElementById('modalPropSpecs');
  if (specsContainer) {
    specsContainer.innerHTML = `
      <div class="spec-item"><i class="fas fa-bed"></i> <strong>${prop.specs?.bedrooms || 0}</strong> ${t('spec_bedrooms')}</div>
      <div class="spec-item"><i class="fas fa-bath"></i> <strong>${prop.specs?.bathrooms || 0}</strong> ${t('spec_bathrooms')}</div>
      <div class="spec-item"><i class="fas fa-vector-square"></i> <strong>${prop.specs?.area_sqm || 0}</strong> ${t('spec_sqm')} (${prop.specs?.area_sqft || 0} ${t('spec_sqft')})</div>
      <div class="spec-item"><i class="fas fa-layer-group"></i> <strong>${prop.specs?.floors || 1}</strong> ${t('spec_floors')}</div>
    `;
  }

  // Amenities
  const amenitiesContainer = document.getElementById('modalPropAmenities');
  if (amenitiesContainer && Array.isArray(prop.amenities)) {
    amenitiesContainer.innerHTML = prop.amenities.map(amenityKey => `
      <div class="amenity-chip">
        <i class="fas fa-check-circle"></i>
        <span>${t('amenity_' + amenityKey) || amenityKey}</span>
      </div>
    `).join('');
  }

  // Set action buttons in modal
  const bookingBtn = document.getElementById('modalBookingBtn');
  if (bookingBtn) {
    bookingBtn.onclick = (e) => {
      if (e) e.stopPropagation();
      closeModals();
      openViewingModal(prop.id);
    };
  }

  const whatsappBtn = document.getElementById('modalWhatsappBtn');
  if (whatsappBtn) {
    const msg = encodeURIComponent(`مرحباً عقارات الهدى، أود الاستفسار وحجز معاينة للعقار في الشيخ زايد: ${title} (المعرف: ${prop.id})`);
    whatsappBtn.href = `https://wa.me/201000009999?text=${msg}`;
  }
}

function setGalleryImage(index) {
  const media = state.selectedPropertyMedia;
  if (!media || media.length === 0) return;
  state.activeGalleryIndex = index;
  renderGalleryMainMedia(media[index]);

  document.querySelectorAll('.gallery-thumb').forEach((thumb, idx) => {
    thumb.classList.toggle('active', idx === index);
  });
}

function nextGalleryImage() {
  const media = state.selectedPropertyMedia;
  if (!media || media.length === 0) return;
  state.activeGalleryIndex = (state.activeGalleryIndex + 1) % media.length;
  setGalleryImage(state.activeGalleryIndex);
}

function prevGalleryImage() {
  const media = state.selectedPropertyMedia;
  if (!media || media.length === 0) return;
  state.activeGalleryIndex = (state.activeGalleryIndex - 1 + media.length) % media.length;
  setGalleryImage(state.activeGalleryIndex);
}

// ==========================================================================
// Viewing Booking Modal (طلب معاينة)
// ==========================================================================
function openViewingModal(propId) {
  const prop = state.properties.find(p => p.id === propId);
  const propIdInput = document.getElementById('viewingPropId');
  const propTitleBadge = document.getElementById('viewingPropTitleBadge');

  if (prop && propIdInput && propTitleBadge) {
    propIdInput.value = prop.id;
    propTitleBadge.textContent = getPropText(prop.title);
  }

  const dateInput = document.getElementById('viewingDate');
  if (dateInput) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dateInput.min = tomorrow.toISOString().split('T')[0];
    dateInput.value = tomorrow.toISOString().split('T')[0];
  }

  const modal = document.getElementById('viewingModal');
  if (modal) {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }
}

async function handleViewingSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');

  const payload = {
    property_id: form.property_id.value || null,
    client_name: form.client_name.value,
    client_phone: form.client_phone.value,
    client_email: form.client_email.value,
    preferred_date: form.preferred_date.value,
    preferred_time: form.preferred_time.value,
    viewing_mode: form.viewing_mode.value,
    notes: form.notes.value
  };

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${t('loading')}`;
    }

    const res = await fetch('/api/viewings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    if (json.success) {
      showToast(t('viewing_success_title'), 'success');
      form.reset();
      closeModals();
    } else {
      showToast(json.message || 'Error booking viewing', 'error');
    }
  } catch (err) {
    console.error('Failed to submit viewing:', err);
    showToast('Connection error. Please try again.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fas fa-check-circle"></i> ${t('btn_submit_booking')}`;
    }
  }
}

// ==========================================================================
// Contact & Inquiry Form
// ==========================================================================
async function handleContactSubmit(e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');

  const payload = {
    name: form.name.value,
    email: form.email.value,
    phone: form.phone.value,
    subject: form.subject.value,
    message: form.message.value
  };

  try {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${t('loading')}`;
    }

    const res = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    if (json.success) {
      showToast(t('form_success'), 'success');
      form.reset();
    } else {
      showToast(json.message || 'Error submitting inquiry', 'error');
    }
  } catch (err) {
    console.error('Failed to submit inquiry:', err);
    showToast('Connection error. Please try again.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fas fa-paper-plane"></i> ${t('form_submit')}`;
    }
  }
}

// ==========================================================================
// Wishlist Management
// ==========================================================================
function toggleWishlist(propId, event) {
  if (event) event.stopPropagation();

  const idx = state.wishlist.indexOf(propId);
  if (idx === -1) {
    state.wishlist.push(propId);
    showToast(t('btn_add_to_wishlist'), 'success');
  } else {
    state.wishlist.splice(idx, 1);
    showToast(t('btn_remove_from_wishlist'), 'warning');
  }

  localStorage.setItem('alhuda_wishlist', JSON.stringify(state.wishlist));
  updateWishlistUI();
  renderProperties();
}

function updateWishlistUI() {
  const badge = document.getElementById('wishlistBadgeCount');
  if (badge) {
    badge.textContent = state.wishlist.length;
    badge.style.display = state.wishlist.length > 0 ? 'flex' : 'none';
  }

  const wishlistContainer = document.getElementById('wishlistItemsContainer');
  const totalValEl = document.getElementById('wishlistTotalValue');

  if (!wishlistContainer) return;

  const wishlistedProps = state.properties.filter(p => state.wishlist.includes(p.id));

  if (wishlistedProps.length === 0) {
    wishlistContainer.innerHTML = `
      <div style="text-align: center; padding: 3rem 1rem; color: var(--text-secondary);">
        <i class="far fa-heart" style="font-size: 2.5rem; color: var(--gold-primary); margin-bottom: 1rem; opacity: 0.5;"></i>
        <p>${t('wishlist_empty')}</p>
      </div>
    `;
    if (totalValEl) totalValEl.textContent = formatPrice(0);
    return;
  }

  let totalEGP = 0;
  wishlistContainer.innerHTML = wishlistedProps.map(prop => {
    totalEGP += (prop.price || 0);

    return `
      <div class="wishlist-item" onclick="openPropertyModal('${prop.id}')" style="cursor: pointer;">
        <img src="${getPropertyThumbnail(prop)}" alt="${getPropText(prop.title)}" class="wishlist-item-img" />
        <div class="wishlist-item-info">
          <h4 class="wishlist-item-title">${getPropText(prop.title)}</h4>
          <span class="wishlist-item-price">${formatPrice(prop.price)}</span>
          <button class="btn-luxury" style="margin-top: 0.5rem; padding: 0.4rem 0.8rem; font-size: 0.75rem;" onclick="event.stopPropagation(); openViewingModal('${prop.id}'); toggleWishlistDrawer();">
            <i class="fas fa-calendar-check"></i> ${t('btn_request_viewing')}
          </button>
        </div>
        <button class="wishlist-remove-btn" onclick="event.stopPropagation(); toggleWishlist('${prop.id}', event)">
          <i class="fas fa-trash-alt"></i>
        </button>
      </div>
    `;
  }).join('');

  if (totalValEl) totalValEl.textContent = formatPrice(totalEGP);
}

function toggleWishlistDrawer() {
  const drawer = document.getElementById('wishlistDrawerBackdrop');
  if (drawer) {
    drawer.classList.toggle('active');
  }
}

// ==========================================================================
// Interactive Mortgage / Installment Calculator (in EGP)
// ==========================================================================
function initMortgageCalculator() {
  const priceSlider = document.getElementById('calcPriceSlider');
  const downSlider = document.getElementById('calcDownSlider');
  const termSlider = document.getElementById('calcTermSlider');
  const rateSlider = document.getElementById('calcRateSlider');

  if (priceSlider) priceSlider.addEventListener('input', calculateMortgage);
  if (downSlider) downSlider.addEventListener('input', calculateMortgage);
  if (termSlider) termSlider.addEventListener('input', calculateMortgage);
  if (rateSlider) rateSlider.addEventListener('input', calculateMortgage);

  calculateMortgage();
}

function calculateMortgage() {
  const priceSlider = document.getElementById('calcPriceSlider');
  const downSlider = document.getElementById('calcDownSlider');
  const termSlider = document.getElementById('calcTermSlider');
  const rateSlider = document.getElementById('calcRateSlider');

  if (!priceSlider || !downSlider || !termSlider || !rateSlider) return;

  const price = parseFloat(priceSlider.value) || 25000000;
  const downPct = parseFloat(downSlider.value) || 20;
  const years = parseFloat(termSlider.value) || 10;
  const annualRate = parseFloat(rateSlider.value) || 8.5;

  const downAmount = price * (downPct / 100);
  const loanPrincipal = price - downAmount;
  const monthlyRate = (annualRate / 100) / 12;
  const totalMonths = years * 12;

  let monthlyPayment = 0;
  if (monthlyRate > 0) {
    monthlyPayment = loanPrincipal * (monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) / (Math.pow(1 + monthlyRate, totalMonths) - 1);
  } else {
    monthlyPayment = loanPrincipal / totalMonths;
  }

  const totalPaid = monthlyPayment * totalMonths;
  const totalInterest = totalPaid - loanPrincipal;

  // Update Display Labels
  document.getElementById('calcPriceVal').textContent = formatPrice(price);
  document.getElementById('calcDownVal').textContent = `${downPct}% (${formatPrice(downAmount)})`;
  document.getElementById('calcTermVal').textContent = `${years} ${t('calc_years')}`;
  document.getElementById('calcRateVal').textContent = `${annualRate}%`;

  document.getElementById('calcMonthlyPayment').textContent = formatPrice(monthlyPayment);
  document.getElementById('calcLoanAmount').textContent = formatPrice(loanPrincipal);
  document.getElementById('calcTotalInterest').textContent = formatPrice(totalInterest);
}

// ==========================================================================
// Toast Notifications
// ==========================================================================
function showToast(message, type = 'gold') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.innerHTML = `
    <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}" style="color: var(--gold-light);"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    toast.style.transition = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ==========================================================================
// Header Scroll Effect & Modals Close
// ==========================================================================
function initHeaderScroll() {
  const header = document.querySelector('.site-header');
  if (!header) return;

  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });
}

function closeModals() {
  document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.classList.remove('active');
  });
  document.body.style.overflow = '';
}

// Mobile Navigation Drawer Toggle
function toggleMobileNav() {
  const drawer = document.getElementById('mobileNavDrawer');
  const backdrop = document.getElementById('mobileDrawerBackdrop');
  if (drawer && backdrop) {
    const isActive = drawer.classList.contains('active');
    drawer.classList.toggle('active', !isActive);
    backdrop.classList.toggle('active', !isActive);
    document.body.style.overflow = !isActive ? 'hidden' : '';
  }
}

// ==========================================================================
// Property Comparison Engine (Side-by-Side Sheikh Zayed Comparison)
// ==========================================================================
function toggleCompare(propId, e) {
  if (e) e.stopPropagation();

  const idx = state.compareList.indexOf(propId);
  if (idx > -1) {
    state.compareList.splice(idx, 1);
    showToast(t('btn_remove_from_compare') + ' ✓', 'info');
  } else {
    if (state.compareList.length >= 4) {
      alert(t('compare_max_alert') || 'You can compare up to 4 properties.');
      return;
    }
    state.compareList.push(propId);
    showToast(t('btn_add_to_compare') + ' ⚖️', 'gold');
  }

  localStorage.setItem('alhuda_compare', JSON.stringify(state.compareList));
  updateCompareUI();
  renderProperties();
}

function clearCompareList() {
  state.compareList = [];
  localStorage.setItem('alhuda_compare', JSON.stringify([]));
  updateCompareUI();
  renderProperties();
  closeModals();
}

function updateCompareUI() {
  const count = state.compareList.length;
  const badge = document.getElementById('compareBadgeCount');
  const bar = document.getElementById('floatingCompareBar');
  const barCount = document.getElementById('compareBarCount');
  const barText = document.getElementById('compareBarText');

  // Dynamically avoid any overlap between floating compare bar and WhatsApp button
  document.body.classList.toggle('has-compare-bar', count > 0);

  if (badge) {
    badge.textContent = count;
    badge.style.display = count > 0 ? 'flex' : 'none';
  }

  if (bar) {
    bar.style.display = count > 0 ? 'block' : 'none';
  }

  if (barCount) barCount.textContent = count;
  if (barText) barText.textContent = t('compare_bar_title', { count });
}

function openCompareModal() {
  const modal = document.getElementById('compareModal');
  const container = document.getElementById('compareTableWrapper');
  if (!modal || !container) return;

  if (state.compareList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 3rem; background: var(--bg-card); border-radius: var(--radius-md);">
        <i class="fas fa-balance-scale" style="font-size: 3rem; color: var(--gold-primary); margin-bottom: 1rem; opacity: 0.5;"></i>
        <h4 style="font-size: 1.15rem; margin-bottom: 0.5rem;">${t('compare_empty')}</h4>
      </div>
    `;
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    return;
  }

  const comparedProps = state.properties.filter(p => state.compareList.includes(p.id));

  // Find best values
  const prices = comparedProps.map(p => Number(p.price) || 0).filter(Boolean);
  const areas = comparedProps.map(p => Number(p.specs?.area_sqm) || 0).filter(Boolean);
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxArea = areas.length ? Math.max(...areas) : null;

  let tableHtml = `
    <table class="compare-table">
      <thead>
        <tr>
          <th>${t('modal_details_title') || 'المواصفة'}</th>
          ${comparedProps.map(p => {
            const title = getPropText(p.title);
            const media = getPropertyThumbnail(p);
            return `
              <th class="compare-prop-head">
                <button class="btn-text-link" style="position: absolute; top: 0.5rem; right: 0.5rem; color: #ef4444;" onclick="toggleCompare('${p.id}')">
                  <i class="fas fa-times-circle"></i>
                </button>
                <img src="${media}" alt="${title}" class="compare-prop-img" />
                <div style="font-size: 0.95rem; font-weight: 700; line-height: 1.3; margin-bottom: 0.5rem;">${title}</div>
                <button class="btn-luxury" style="padding: 0.35rem 0.85rem; font-size: 0.8rem; width: 100%;" onclick="openPropertyModal('${p.id}')">
                  ${t('btn_view_details')}
                </button>
              </th>
            `;
          }).join('')}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>${t('filter_price_label')}</th>
          ${comparedProps.map(p => {
            const isBest = Number(p.price) === minPrice && prices.length > 1;
            return `<td class="${isBest ? 'compare-cell-best' : ''}">${formatPrice(p.price)}</td>`;
          }).join('')}
        </tr>
        <tr>
          <th>${t('spec_area')}</th>
          ${comparedProps.map(p => {
            const isBest = Number(p.specs?.area_sqm) === maxArea && areas.length > 1;
            return `<td class="${isBest ? 'compare-cell-best' : ''}">${p.specs?.area_sqm || 0} ${t('spec_sqm')}</td>`;
          }).join('')}
        </tr>
        <tr>
          <th>${t('spec_bedrooms')}</th>
          ${comparedProps.map(p => `<td>${p.specs?.bedrooms || 0} ${t('spec_bedrooms')}</td>`).join('')}
        </tr>
        <tr>
          <th>${t('spec_bathrooms')}</th>
          ${comparedProps.map(p => `<td>${p.specs?.bathrooms || 0} ${t('spec_bathrooms')}</td>`).join('')}
        </tr>
        <tr>
          <th>${t('filter_city_label')}</th>
          ${comparedProps.map(p => `<td>${getPropText(p.location?.district)}</td>`).join('')}
        </tr>
        <tr>
          <th>${t('filter_type_label')}</th>
          ${comparedProps.map(p => `<td>${p.type || 'Villa'}</td>`).join('')}
        </tr>
        <tr>
          <th>${t('modal_amenities_title')}</th>
          ${comparedProps.map(p => `<td>${Array.isArray(p.amenities) && p.amenities.length ? p.amenities.join(', ') : '—'}</td>`).join('')}
        </tr>
      </tbody>
    </table>
  `;

  container.innerHTML = tableHtml;
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

// ==========================================================================
// Property PDF Brochure Generator (Al Huda Luxury PDF)
// ==========================================================================
async function exportCurrentPropertyPDF() {
  if (!state.selectedProperty) return;
  const prop = state.selectedProperty;
  const btn = document.getElementById('modalPdfBtn');
  const originalText = btn ? btn.innerHTML : '';

  try {
    if (btn) {
      btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> ${t('btn_exporting_pdf') || 'جاري التحضير...'}`;
      btn.disabled = true;
    }

    const title = getPropText(prop.title);
    const desc = getPropText(prop.description);
    const district = getPropText(prop.location?.district);
    const media = getPropertyThumbnail(prop);
    const currentLang = currentLanguage || 'ar';
    const isRtl = currentLang === 'ar';

    const pdfContainer = document.createElement('div');
    pdfContainer.dir = isRtl ? 'rtl' : 'ltr';
    pdfContainer.style.cssText = `
      position: fixed; left: -9999px; top: -9999px; width: 800px;
      background: #ffffff; color: #111827; font-family: 'Cairo', Arial, sans-serif;
      padding: 40px; border-radius: 12px;
    `;

    pdfContainer.innerHTML = `
      <div style="border-bottom: 2px solid #d4af37; padding-bottom: 15px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <h1 style="font-size: 24px; font-weight: 800; color: #0b1329; margin: 0;">عقارات الهدى | AL HUDA REAL ESTATE</h1>
          <p style="font-size: 13px; color: #d4af37; margin: 4px 0 0 0; font-weight: 600;">فخامة التملك في مدينة الشيخ زايد - مصر</p>
        </div>
        <div style="text-align: ${isRtl ? 'left' : 'right'}; font-size: 12px; color: #6b7280;">
          <p style="margin: 0;">+20 100 000 9999</p>
          <p style="margin: 0;">info@alhuda-zayed.com</p>
        </div>
      </div>

      <div style="margin-bottom: 20px; border-radius: 10px; overflow: hidden; height: 320px;">
        <img src="${media}" style="width: 100%; height: 100%; object-fit: cover;" alt="${title}" />
      </div>

      <div style="margin-bottom: 20px;">
        <span style="background: #fef3c7; color: #92400e; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700;">
          📍 ${district} • مدينة الشيخ زايد
        </span>
        <h2 style="font-size: 22px; font-weight: 800; color: #0f172a; margin: 10px 0;">${title}</h2>
        <div style="font-size: 22px; font-weight: 800; color: #b45309; margin: 10px 0;">
          ${formatPrice(prop.price)}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 25px; background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0;">
        <div style="text-align: center;">
          <div style="font-size: 11px; color: #64748b;">${t('spec_bedrooms')}</div>
          <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">${prop.specs?.bedrooms || 0}</div>
        </div>
        <div style="text-align: center;">
          <div style="font-size: 11px; color: #64748b;">${t('spec_bathrooms')}</div>
          <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">${prop.specs?.bathrooms || 0}</div>
        </div>
        <div style="text-align: center;">
          <div style="font-size: 11px; color: #64748b;">${t('spec_area')}</div>
          <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">${prop.specs?.area_sqm || 0} م²</div>
        </div>
        <div style="text-align: center;">
          <div style="font-size: 11px; color: #64748b;">${t('spec_floors')}</div>
          <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">${prop.specs?.floors || 1}</div>
        </div>
      </div>

      <div style="margin-bottom: 20px;">
        <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
          ${t('modal_details_title')}
        </h3>
        <p style="font-size: 13px; line-height: 1.8; color: #334155; margin: 0;">${desc}</p>
      </div>

      ${Array.isArray(prop.amenities) && prop.amenities.length ? `
        <div style="margin-bottom: 25px;">
          <h3 style="font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
            ${t('modal_amenities_title')}
          </h3>
          <div style="display: flex; flex-wrap: wrap; gap: 8px;">
            ${prop.amenities.map(a => `<span style="background: #f1f5f9; color: #334155; font-size: 12px; padding: 4px 10px; border-radius: 6px;">✓ ${a}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      <div style="border-top: 2px solid #d4af37; padding-top: 15px; margin-top: 30px; text-align: center; font-size: 11px; color: #94a3b8;">
        شركة عقارات الهدى - فرع مدينة الشيخ زايد | جميع الحقوق محفوظة © 2026
      </div>
    `;

    document.body.appendChild(pdfContainer);

    if (window.html2pdf) {
      await window.html2pdf().set({
        margin: 10,
        filename: `AlHuda-Property-${prop.id}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(pdfContainer).save();
      showToast('تم تحميل البروشور بنجاح ✓', 'success');
    } else {
      window.print();
    }

    pdfContainer.remove();
  } catch (err) {
    console.error('Failed to export PDF:', err);
    showToast('تعذر تحميل الـ PDF، يرجى المحاولة مرة أخرى', 'error');
  } finally {
    if (btn) {
      btn.innerHTML = originalText;
      btn.disabled = false;
    }
  }
}

