/**
 * Al Huda Real Estate - Executive Admin Dashboard Controller
 * Specialized for Sheikh Zayed City, Egypt | Currency: EGP
 */

const adminState = {
  properties: [],
  viewings: [],
  inquiries: [],
  stats: {},
  editingPropertyId: null,
  filters: {
    search: '',
    compound: 'all',
    status: 'all'
  }
};

document.addEventListener('DOMContentLoaded', () => {
  initAdminNav();
  loadAllAdminData();
  initAdminForms();
});

// Re-render when language is switched
window.addEventListener('alhuda_language_changed', () => {
  renderPropertiesTable();
  renderViewingsTable();
  renderInquiriesTable();
  renderStatsView();
});

// ==========================================================================
// Admin Navigation & Tabs
// ==========================================================================
function initAdminNav() {
  document.querySelectorAll('.admin-nav-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.admin-nav-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.admin-view-section').forEach(s => s.classList.remove('active'));

      item.classList.add('active');
      const targetView = document.getElementById(item.dataset.target);
      if (targetView) targetView.classList.add('active');
    });
  });
}

// ==========================================================================
// Load All Data
// ==========================================================================
async function loadAllAdminData() {
  await Promise.all([
    fetchStats(),
    fetchAdminProperties(),
    fetchAdminViewings(),
    fetchAdminInquiries()
  ]);
}

async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    const json = await res.json();
    if (json.success) {
      adminState.stats = json.data;
      renderStatsView();
    }
  } catch (err) {
    console.error('Failed to fetch stats:', err);
  }
}

async function fetchAdminProperties() {
  try {
    const res = await fetch('/api/properties');
    const json = await res.json();
    if (json.success) {
      adminState.properties = json.data;
      renderPropertiesTable();
    }
  } catch (err) {
    console.error('Failed to fetch properties:', err);
  }
}

async function fetchAdminViewings() {
  try {
    const res = await fetch('/api/viewings');
    const json = await res.json();
    if (json.success) {
      adminState.viewings = json.data;
      renderViewingsTable();

      const badge = document.getElementById('viewingsNavBadge');
      const pendingCount = adminState.viewings.filter(v => v.status === 'pending').length;
      if (badge) {
        badge.textContent = pendingCount;
        badge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
      }
    }
  } catch (err) {
    console.error('Failed to fetch viewings:', err);
  }
}

async function fetchAdminInquiries() {
  try {
    const res = await fetch('/api/inquiries');
    const json = await res.json();
    if (json.success) {
      adminState.inquiries = json.data;
      renderInquiriesTable();

      const badge = document.getElementById('inquiriesNavBadge');
      const newCount = adminState.inquiries.filter(i => i.status === 'new').length;
      if (badge) {
        badge.textContent = newCount;
        badge.style.display = newCount > 0 ? 'inline-block' : 'none';
      }
    }
  } catch (err) {
    console.error('Failed to fetch inquiries:', err);
  }
}

// ==========================================================================
// Render Stats Overview
// ==========================================================================
function renderStatsView() {
  const s = adminState.stats;
  if (!s) return;

  const totalPropsEl = document.getElementById('kpiTotalProps');
  if (totalPropsEl) totalPropsEl.textContent = s.totalProperties || 0;

  const totalValueEl = document.getElementById('kpiTotalValue');
  if (totalValueEl) totalValueEl.textContent = formatPrice(s.totalPortfolioValueEGP || 0);

  const totalViewingsEl = document.getElementById('kpiTotalViewings');
  if (totalViewingsEl) totalViewingsEl.textContent = s.totalViewings || 0;

  const pendingViewingsEl = document.getElementById('kpiPendingViewings');
  if (pendingViewingsEl) pendingViewingsEl.textContent = s.pendingViewings || 0;

  // Breakdown render
  const breakdownContainer = document.getElementById('typeBreakdownList');
  if (breakdownContainer && s.typeBreakdown) {
    breakdownContainer.innerHTML = Object.entries(s.typeBreakdown).map(([type, count]) => `
      <div style="display: flex; justify-content: space-between; padding: 0.75rem 0; border-bottom: 1px solid rgba(255,255,255,0.05);">
        <span style="color: var(--text-dim); text-transform: capitalize;">${t('filter_type_' + type) || type}</span>
        <strong style="color: var(--admin-gold-light); font-weight: 700;">${count}</strong>
      </div>
    `).join('');
  }
}

// ==========================================================================
// Filter Helper for Properties
// ==========================================================================
function getFilteredProperties() {
  return adminState.properties.filter(prop => {
    // 1. Status Filter
    if (adminState.filters.status !== 'all' && prop.status !== adminState.filters.status) {
      return false;
    }
    // 2. Compound Filter
    if (adminState.filters.compound !== 'all') {
      const target = adminState.filters.compound.toLowerCase();
      const distAr = (prop.location?.district?.ar || '').toLowerCase();
      const distEn = (prop.location?.district?.en || '').toLowerCase();
      if (!distAr.includes(target) && !distEn.includes(target)) {
        return false;
      }
    }
    // 3. Search Query
    if (adminState.filters.search.trim()) {
      const q = adminState.filters.search.trim().toLowerCase();
      const titleAr = (prop.title?.ar || '').toLowerCase();
      const titleEn = (prop.title?.en || '').toLowerCase();
      const distAr = (prop.location?.district?.ar || '').toLowerCase();
      const distEn = (prop.location?.district?.en || '').toLowerCase();
      const id = (prop.id || '').toLowerCase();
      const priceStr = String(prop.price || '');
      if (!titleAr.includes(q) && !titleEn.includes(q) && !distAr.includes(q) && !distEn.includes(q) && !id.includes(q) && !priceStr.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

// ==========================================================================
// Render Properties Table & CRUD
// ==========================================================================
function renderPropertiesTable() {
  const tbody = document.getElementById('propertiesTableBody');
  if (!tbody) return;

  const filtered = getFilteredProperties();

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align:center; padding: 3rem 1rem; color: var(--text-dim);">
          <div style="font-size: 2rem; color: var(--admin-gold); margin-bottom: 0.6rem;"><i class="fas fa-search"></i></div>
          <p style="font-size: 0.95rem; font-weight: 600;">${adminState.properties.length === 0 ? 'لا توجد عقارات في قاعدة البيانات.' : 'لا توجد نتائج مطابقة لبحثك في الشيخ زايد.'}</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(prop => {
    const title = getPropText(prop.title);
    const district = getPropText(prop.location?.district);
    const mainImg = (prop.images || []).find(url => !/\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url))
      || prop.images?.[0]
      || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c';

    // Status pill
    let statusPill = `<span class="badge-tag badge-sale">${t('status_for_sale')}</span>`;
    if (prop.status === 'for-rent') {
      statusPill = `<span class="badge-tag badge-rent">${t('status_for_rent')}</span>`;
    } else if (prop.status === 'furnished-rent') {
      statusPill = `<span class="badge-tag badge-gold">${t('status_furnished_rent')}</span>`;
    }

    return `
      <tr>
        <td>
          <div class="table-prop-cell">
            <img src="${mainImg}" alt="${title}" class="table-prop-img" loading="lazy" />
            <div>
              <div class="table-prop-title" title="${title}">${title}</div>
              <div class="table-prop-sub">${prop.id} • ${prop.specs?.area_sqm || 0} ${t('spec_sqm')}</div>
            </div>
          </div>
        </td>
        <td><strong style="color: var(--admin-gold-light);">${formatPrice(prop.price)}</strong></td>
        <td><span style="text-transform: capitalize;">${t('filter_type_' + prop.type) || prop.type}</span></td>
        <td>${district}</td>
        <td>${statusPill}</td>
        <td>
          <button type="button" class="btn-icon-sm" onclick="togglePropertyFeatured('${prop.id}')" title="${prop.featured ? 'إلغاء التمييز' : 'تمييز العقار في الصفحة الأولى'}" style="background: ${prop.featured ? 'rgba(212, 175, 55, 0.2)' : 'transparent'};">
            <i class="fas fa-star" style="color: ${prop.featured ? 'var(--admin-gold)' : 'var(--text-dim)'};"></i>
          </button>
        </td>
        <td>
          <div class="table-actions">
            <button class="btn-icon-sm" onclick="openQuickReviewModal('${prop.id}')" title="${t('admin_quick_view')}">
              <i class="fas fa-eye"></i>
            </button>
            <a href="/index.html#property-${prop.id}" target="_blank" class="btn-icon-sm" title="${t('admin_view_live')}">
              <i class="fas fa-external-link-alt"></i>
            </a>
            <button class="btn-icon-sm" onclick="openEditPropertyModal('${prop.id}')" title="Edit">
              <i class="fas fa-edit"></i>
            </button>
            <button class="btn-icon-sm delete" onclick="deleteProperty('${prop.id}')" title="Delete">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// Toggle Featured property directly from table
async function togglePropertyFeatured(propId) {
  const prop = adminState.properties.find(p => p.id === propId);
  if (!prop) return;

  const newFeatured = !prop.featured;
  try {
    const res = await fetch(`/api/properties/${propId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...prop, featured: newFeatured })
    });
    const json = await res.json();
    if (json.success) {
      prop.featured = newFeatured;
      renderPropertiesTable();
      showToast(newFeatured ? 'تم تمييز العقار بنجاح في الصفحة الأولى ⭐' : 'تم إلغاء تمييز العقار', 'success');
    } else {
      showToast(json.message || 'خطأ في التعديل', 'error');
    }
  } catch (err) {
    console.error('Failed to toggle featured:', err);
    showToast('خطأ في الاتصال بالخادم', 'error');
  }
}

// Quick Property Inspection & Review Modal
function openQuickReviewModal(propId) {
  const prop = adminState.properties.find(p => p.id === propId);
  if (!prop) return;

  const modal = document.getElementById('quickReviewModal');
  const reviewBody = document.getElementById('reviewModalBody');
  const idEl = document.getElementById('reviewModalId');

  if (idEl) idEl.textContent = `الكود: ${prop.id}`;

  const title = getPropText(prop.title);
  const desc = getPropText(prop.description);
  const district = getPropText(prop.location?.district);
  const address = getPropText(prop.location?.address);
  const allMedia = [...(prop.images || []), ...(prop.videos || [])];
  const coverImg = (prop.images || []).find(url => !/\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url))
    || prop.images?.[0]
    || 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c';

  let statusBadge = `<span class="badge-tag badge-sale">${t('status_for_sale')}</span>`;
  if (prop.status === 'for-rent') statusBadge = `<span class="badge-tag badge-rent">${t('status_for_rent')}</span>`;
  else if (prop.status === 'furnished-rent') statusBadge = `<span class="badge-tag badge-gold">${t('status_furnished_rent')}</span>`;

  if (reviewBody) {
    reviewBody.innerHTML = `
      <div style="display: grid; grid-template-columns: 240px 1fr; gap: 1.5rem; align-items: start; margin-bottom: 1.5rem;">
        <div style="position: relative; border-radius: 12px; overflow: hidden; height: 180px; box-shadow: 0 8px 24px rgba(0,0,0,0.4); border: 1px solid rgba(212,175,55,0.2);">
          <img src="${coverImg}" alt="${title}" style="width: 100%; height: 100%; object-fit: cover;" />
          <div style="position: absolute; top: 8px; right: 8px;">${statusBadge}</div>
          <div style="position: absolute; bottom: 8px; left: 8px; background: rgba(0,0,0,0.7); backdrop-filter: blur(6px); padding: 3px 8px; border-radius: 6px; font-size: 0.72rem; color: #fff;">
            <i class="fas fa-photo-video"></i> ${allMedia.length} وسائط
          </div>
        </div>
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.5rem;">
            <h4 style="font-size: 1.15rem; font-weight: 700; color: #fff; line-height: 1.4;">${title}</h4>
            <div style="font-size: 1.25rem; font-weight: 800; color: var(--admin-gold-light); white-space: nowrap;">${formatPrice(prop.price)}</div>
          </div>
          <div style="color: var(--text-dim); font-size: 0.85rem; margin-bottom: 0.75rem;">
            <i class="fas fa-map-marker-alt" style="color: var(--admin-gold);"></i> ${district} ${address ? '• ' + address : ''}
          </div>
          <p style="font-size: 0.85rem; color: var(--text-dim); line-height: 1.6; max-height: 70px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;">
            ${desc || 'لا يوجد وصف تفصيلي إضافي متاح لهذا العقار.'}
          </p>
        </div>
      </div>

      <!-- Specs Pills Grid -->
      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.75rem; background: rgba(255,255,255,0.02); border: 1px solid rgba(255,255,255,0.06); padding: 1rem; border-radius: 12px; margin-bottom: 1.5rem; text-align: center;">
        <div>
          <div style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 0.25rem;">${t('spec_area')}</div>
          <strong style="color: #fff; font-size: 0.95rem;">${prop.specs?.area_sqm || 0} ${t('spec_sqm')}</strong>
        </div>
        <div>
          <div style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 0.25rem;">${t('spec_bedrooms')}</div>
          <strong style="color: #fff; font-size: 0.95rem;">${prop.specs?.bedrooms || 0}</strong>
        </div>
        <div>
          <div style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 0.25rem;">${t('spec_bathrooms')}</div>
          <strong style="color: #fff; font-size: 0.95rem;">${prop.specs?.bathrooms || 0}</strong>
        </div>
        <div>
          <div style="font-size: 0.75rem; color: var(--text-dim); margin-bottom: 0.25rem;">${t('spec_floors')}</div>
          <strong style="color: #fff; font-size: 0.95rem;">${prop.specs?.floors || 1}</strong>
        </div>
      </div>

      <!-- Quick Action Controls -->
      <div style="display: flex; gap: 0.75rem; justify-content: flex-end; flex-wrap: wrap;">
        <button type="button" class="btn-luxury" style="padding: 0.6rem 1.2rem; font-size: 0.85rem;" onclick="closeAdminModals(); openEditPropertyModal('${prop.id}');">
          <i class="fas fa-edit"></i> تعديل العقار
        </button>
        <a href="/index.html#property-${prop.id}" target="_blank" class="btn-luxury" style="padding: 0.6rem 1.2rem; font-size: 0.85rem; background: rgba(59, 130, 246, 0.15); border-color: rgba(59, 130, 246, 0.4); color: #60a5fa;">
          <i class="fas fa-external-link-alt"></i> مشاهدة في الموقع الرئيسي
        </a>
      </div>
    `;
  }

  if (modal) modal.classList.add('active');
}

// ==========================================================================
// Render Viewing Bookings Table (طلبات المعاينة)
// ==========================================================================
function renderViewingsTable() {
  const tbody = document.getElementById('viewingsTableBody');
  if (!tbody) return;

  if (adminState.viewings.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 2rem;">No viewing requests yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminState.viewings.map(v => {
    const propTitle = getPropText(v.property_title);
    const dateFormatted = v.preferred_date || '-';
    const timeFormatted = v.preferred_time || '-';
    const modeLabel = v.viewing_mode === 'virtual-3d' ? '3D Virtual Tour' : 'In-Person (VIP)';

    const cleanPhone = v.client_phone ? v.client_phone.replace(/[^0-9]/g, '') : '';
    const whatsappMsg = encodeURIComponent(`مرحباً ${v.client_name}، نتواصل معكم من شركة عقارات الهدى بالشيخ زايد بخصوص طلب معاينة العقار (${propTitle}) المحدد في تاريخ ${dateFormatted} الساعة ${timeFormatted}. يسعدنا خدمتكم.`);

    return `
      <tr>
        <td>
          <div style="font-weight: 700; color: #fff;">${v.client_name}</div>
          <div style="font-size: 0.78rem; color: var(--text-dim);">${v.client_phone}</div>
          <div style="font-size: 0.75rem; color: var(--text-dim);">${v.client_email || ''}</div>
        </td>
        <td>
          <div style="font-weight: 600; max-width: 200px;" title="${propTitle}">${propTitle}</div>
          <div style="font-size: 0.75rem; color: var(--admin-gold-light);">${v.property_id || ''}</div>
        </td>
        <td>
          <div><i class="far fa-calendar-alt"></i> ${dateFormatted}</div>
          <div style="font-size: 0.78rem; color: var(--text-dim);"><i class="far fa-clock"></i> ${timeFormatted}</div>
        </td>
        <td>
          <span class="badge-tag ${v.viewing_mode === 'virtual-3d' ? 'badge-rent' : 'badge-gold'}">${modeLabel}</span>
        </td>
        <td>
          <select class="admin-select" style="padding: 0.4rem 0.6rem; font-size: 0.8rem; width: auto;" onchange="updateViewingStatus('${v.id}', this.value)">
            <option value="pending" ${v.status === 'pending' ? 'selected' : ''}>${t('admin_status_pending')}</option>
            <option value="confirmed" ${v.status === 'confirmed' ? 'selected' : ''}>${t('admin_status_confirmed')}</option>
            <option value="completed" ${v.status === 'completed' ? 'selected' : ''}>${t('admin_status_completed')}</option>
            <option value="cancelled" ${v.status === 'cancelled' ? 'selected' : ''}>${t('admin_status_cancelled')}</option>
          </select>
        </td>
        <td>
          <p style="font-size: 0.8rem; color: var(--text-dim); max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${v.notes || ''}">
            ${v.notes || '-'}
          </p>
        </td>
        <td>
          <div class="table-actions">
            ${cleanPhone ? `
              <a href="https://wa.me/${cleanPhone}?text=${whatsappMsg}" target="_blank" class="btn-icon-sm whatsapp" title="${t('admin_whatsapp_client')}">
                <i class="fab fa-whatsapp"></i>
              </a>
            ` : ''}
            <button class="btn-icon-sm delete" onclick="deleteViewing('${v.id}')" title="Delete">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function updateViewingStatus(id, newStatus) {
  try {
    const res = await fetch(`/api/viewings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    const json = await res.json();
    if (json.success) {
      showToast('Viewing status updated', 'success');
      fetchAdminViewings();
      fetchStats();
    }
  } catch (err) {
    console.error('Failed to update viewing status:', err);
  }
}

async function deleteViewing(id) {
  if (!confirm('Are you sure you want to delete this viewing request?')) return;

  try {
    const res = await fetch(`/api/viewings/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      showToast('Viewing request deleted', 'success');
      fetchAdminViewings();
      fetchStats();
    }
  } catch (err) {
    console.error('Failed to delete viewing:', err);
  }
}

// ==========================================================================
// Render Inquiries Table
// ==========================================================================
function renderInquiriesTable() {
  const tbody = document.getElementById('inquiriesTableBody');
  if (!tbody) return;

  if (adminState.inquiries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 2rem;">No inquiries received yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = adminState.inquiries.map(inq => {
    const cleanPhone = inq.phone ? inq.phone.replace(/[^0-9]/g, '') : '';
    const whatsappMsg = encodeURIComponent(`مرحباً ${inq.name}، نتواصل معكم من شركة عقارات الهدى بالشيخ زايد بخصوص استفساركم: ${inq.subject || ''}`);

    return `
      <tr>
        <td>
          <div style="font-weight: 700; color: #fff;">${inq.name}</div>
          <div style="font-size: 0.78rem; color: var(--text-dim);">${inq.email || ''}</div>
          <div style="font-size: 0.78rem; color: var(--admin-gold-light);">${inq.phone || ''}</div>
        </td>
        <td><strong>${inq.subject || 'General Inquiry'}</strong></td>
        <td>
          <p style="font-size: 0.85rem; color: var(--text-dim); max-width: 300px;">${inq.message}</p>
        </td>
        <td>
          <select class="admin-select" style="padding: 0.4rem 0.6rem; font-size: 0.8rem; width: auto;" onchange="updateInquiryStatus('${inq.id}', this.value)">
            <option value="new" ${inq.status === 'new' ? 'selected' : ''}>${t('admin_inquiry_new')}</option>
            <option value="in-progress" ${inq.status === 'in-progress' ? 'selected' : ''}>${t('admin_inquiry_progress')}</option>
            <option value="resolved" ${inq.status === 'resolved' ? 'selected' : ''}>${t('admin_inquiry_resolved')}</option>
          </select>
        </td>
        <td>
          <div style="font-size: 0.78rem; color: var(--text-dim);">
            ${new Date(inq.created_at).toLocaleDateString()}
          </div>
        </td>
        <td>
          <div class="table-actions">
            ${cleanPhone ? `
              <a href="https://wa.me/${cleanPhone}?text=${whatsappMsg}" target="_blank" class="btn-icon-sm whatsapp" title="${t('admin_whatsapp_client')}">
                <i class="fab fa-whatsapp"></i>
              </a>
            ` : ''}
            <button class="btn-icon-sm delete" onclick="deleteInquiry('${inq.id}')" title="Delete">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function updateInquiryStatus(id, newStatus) {
  try {
    const res = await fetch(`/api/inquiries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });
    const json = await res.json();
    if (json.success) {
      showToast('Inquiry status updated', 'success');
      fetchAdminInquiries();
      fetchStats();
    }
  } catch (err) {
    console.error('Failed to update inquiry status:', err);
  }
}

async function deleteInquiry(id) {
  if (!confirm('Delete this inquiry?')) return;

  try {
    const res = await fetch(`/api/inquiries/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      showToast('Inquiry deleted', 'success');
      fetchAdminInquiries();
      fetchStats();
    }
  } catch (err) {
    console.error('Failed to delete inquiry:', err);
  }
}

// ==========================================================================
// Property Modal (Add / Edit) Handlers (With Dropdowns & Clean Specs)
// ==========================================================================
function openAddPropertyModal() {
  adminState.editingPropertyId = null;
  const form = document.getElementById('propertyAdminForm');
  if (form) {
    form.reset();
    form.bedrooms.value = "3";
    form.bathrooms.value = "4";
    form.floors.value = "3";
    form.status.value = "for-sale";
  }

  const modalTitle = document.getElementById('propModalTitle');
  if (modalTitle) modalTitle.textContent = t('admin_add_property');

  document.querySelectorAll('#propertyAdminForm input[name="amenities"]').forEach(cb => {
    cb.checked = false;
  });

  document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));

  const existingContainer = document.getElementById('existingMediaContainer');
  const existingGrid = document.getElementById('existingMediaGrid');
  if (existingContainer) existingContainer.style.display = 'none';
  if (existingGrid) existingGrid.innerHTML = '';

  const modal = document.getElementById('propertyAdminModal');
  if (modal) modal.classList.add('active');
}

function openEditPropertyModal(propId) {
  const prop = adminState.properties.find(p => p.id === propId);
  if (!prop) return;

  adminState.editingPropertyId = propId;
  const form = document.getElementById('propertyAdminForm');
  if (!form) return;

  const modalTitle = document.getElementById('propModalTitle');
  if (modalTitle) modalTitle.textContent = t('admin_edit_property');

  // Fill Inputs
  form.title_ar.value = prop.title?.ar || '';
  form.title_en.value = prop.title?.en || '';
  form.desc_ar.value = prop.description?.ar || '';
  form.desc_en.value = prop.description?.en || '';
  form.price.value = prop.price || '';
  form.type.value = prop.type || 'villa';
  form.status.value = prop.status || 'for-sale';
  form.district_ar.value = prop.location?.district?.ar || '';
  form.district_en.value = prop.location?.district?.en || '';
  form.address_ar.value = prop.location?.address?.ar || '';
  form.address_en.value = prop.location?.address?.en || '';

  // Select dropdowns for Bedrooms, Bathrooms, Floors
  form.bedrooms.value = String(prop.specs?.bedrooms || '3');
  form.bathrooms.value = String(prop.specs?.bathrooms || '3');
  form.floors.value = String(prop.specs?.floors || '2');
  form.area_sqm.value = prop.specs?.area_sqm || '';

  form.images.value = [...(prop.images || []), ...(prop.videos || [])].join('\n');
  form.featured.checked = Boolean(prop.featured);
  form.badge_ar.value = prop.badge?.ar || '';
  form.badge_en.value = prop.badge?.en || '';

  // Check amenities
  document.querySelectorAll('#propertyAdminForm input[name="amenities"]').forEach(cb => {
    cb.checked = Array.isArray(prop.amenities) && prop.amenities.includes(cb.value);
  });

  // Highlight active chips if match
  document.querySelectorAll('#compoundPresetChips .preset-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.ar === prop.location?.district?.ar);
  });
  document.querySelectorAll('#badgePresetChips .preset-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.ar === prop.badge?.ar);
  });

  // Render visual media manager for existing photos
  renderExistingMediaManager(prop);

  const modal = document.getElementById('propertyAdminModal');
  if (modal) modal.classList.add('active');
}

// Visual Media Manager in Edit Mode
function renderExistingMediaManager(prop) {
  const container = document.getElementById('existingMediaContainer');
  const grid = document.getElementById('existingMediaGrid');
  if (!container || !grid) return;

  const images = prop.images || [];
  const videos = prop.videos || [];
  const allMedia = [
    ...images.map(url => ({ url, type: 'image' })),
    ...videos.map(url => ({ url, type: 'video' }))
  ];

  if (allMedia.length === 0) {
    container.style.display = 'none';
    grid.innerHTML = '';
    return;
  }

  container.style.display = 'block';
  grid.innerHTML = allMedia.map((item, idx) => {
    const isCover = (idx === 0 && item.type === 'image');
    return `
      <div class="media-manage-item ${isCover ? 'is-cover' : ''}" data-index="${idx}">
        ${item.type === 'video'
          ? `<video src="${item.url}" muted></video><div class="media-type-badge"><i class="fas fa-video"></i></div>`
          : `<img src="${item.url}" alt="thumb" loading="lazy" /><div class="media-type-badge"><i class="fas fa-image"></i></div>`
        }
        <div class="media-manage-actions">
          ${!isCover ? `
            <button type="button" class="btn-media-action cover-btn" onclick="setAsCoverImage(${idx})" title="تعيين كصورة غلاف رئيسية">
              <i class="fas fa-star"></i> غلاف
            </button>
          ` : '<span class="cover-badge"><i class="fas fa-check"></i> غلاف</span>'}
          <button type="button" class="btn-media-action del-btn" onclick="removeExistingMediaItem(${idx})" title="حذف هذه الصورة">
            <i class="fas fa-trash-alt"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function setAsCoverImage(index) {
  const form = document.getElementById('propertyAdminForm');
  if (!form) return;
  const lines = (form.images.value || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (index >= 0 && index < lines.length) {
    const item = lines.splice(index, 1)[0];
    lines.unshift(item);
    form.images.value = lines.join('\n');
    const prop = adminState.properties.find(p => p.id === adminState.editingPropertyId);
    if (prop) {
      prop.images = lines.filter(url => !/\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url));
      prop.videos = lines.filter(url => /\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url));
      renderExistingMediaManager(prop);
    }
    showToast('تم تعيين الصورة كغلاف رئيسي للعقار ⭐', 'success');
  }
}

function removeExistingMediaItem(index) {
  const form = document.getElementById('propertyAdminForm');
  if (!form) return;
  const lines = (form.images.value || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (index >= 0 && index < lines.length) {
    lines.splice(index, 1);
    form.images.value = lines.join('\n');
    const prop = adminState.properties.find(p => p.id === adminState.editingPropertyId);
    if (prop) {
      prop.images = lines.filter(url => !/\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url));
      prop.videos = lines.filter(url => /\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i.test(url));
      renderExistingMediaManager(prop);
    }
    showToast('تمت إزالة الوسيط من العقار', 'warning');
  }
}

function initAdminForms() {
  const form = document.getElementById('propertyAdminForm');
  if (form) {
    form.addEventListener('submit', handleSaveProperty);
  }

  // Compound Preset Chips
  document.querySelectorAll('#compoundPresetChips .preset-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (form) {
        form.district_ar.value = chip.dataset.ar || '';
        form.district_en.value = chip.dataset.en || '';
        document.querySelectorAll('#compoundPresetChips .preset-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
      }
    });
  });

  // Badge Preset Chips
  document.querySelectorAll('#badgePresetChips .preset-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      if (form) {
        form.badge_ar.value = chip.dataset.ar || '';
        form.badge_en.value = chip.dataset.en || '';
        document.querySelectorAll('#badgePresetChips .preset-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
      }
    });
  });

  // Live Search Toolbar
  const searchInput = document.getElementById('adminPropSearch');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      adminState.filters.search = e.target.value;
      renderPropertiesTable();
    });
  }

  // Compound Filter Dropdown
  const compFilter = document.getElementById('adminCompoundFilter');
  if (compFilter) {
    compFilter.addEventListener('change', (e) => {
      adminState.filters.compound = e.target.value;
      renderPropertiesTable();
    });
  }

  // Status Filter Tabs
  document.querySelectorAll('#adminStatusTabs .admin-status-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#adminStatusTabs .admin-status-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      adminState.filters.status = tab.dataset.status || 'all';
      renderPropertiesTable();
    });
  });

  // Close modals on click outside
  document.querySelectorAll('.admin-modal-backdrop').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeAdminModals();
    });
  });
}

async function handleSaveProperty(e) {
  e.preventDefault();
  const form = e.target;
  const submitBtn = form.querySelector('button[type="submit"]');

  // Collect checked amenities
  const checkedAmenities = [];
  form.querySelectorAll('input[name="amenities"]:checked').forEach(cb => {
    checkedAmenities.push(cb.value);
  });

  // 🔼 Upload pending local files first, then collect image/video URLs separately
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<i class="fas fa-cloud-upload-alt fa-spin"></i> جاري رفع الملفات...`;
  }

  // Upload local files to server (already split into images vs videos by type)
  const uploaded = await uploadPendingFiles();
  let allImages = [...uploaded.images];
  let allVideos = [...uploaded.videos];

  // Also collect any manual URLs from the textarea, splitting by file extension
  const textareaUrls = (form.images.value || '')
    .split('\n')
    .map(url => url.trim())
    .filter(url => url.length > 0);

  const VIDEO_EXT_REGEX = /\.(mp4|mov|webm|avi|mkv)(\?.*)?$/i;
  textareaUrls.forEach(url => {
    if (VIDEO_EXT_REGEX.test(url)) {
      allVideos.push(url);
    } else {
      allImages.push(url);
    }
  });

  // Fallback placeholder image if no images provided
  if (allImages.length === 0 && allVideos.length === 0) {
    allImages = ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c'];
  }

  const payload = {
    title: { ar: form.title_ar.value, en: form.title_en.value },
    description: { ar: form.desc_ar.value, en: form.desc_en.value },
    price: Number(form.price.value),
    currency: 'EGP',
    type: form.type.value,
    status: form.status.value,
    location: {
      city: { ar: 'مدينة الشيخ زايد', en: 'Sheikh Zayed City' },
      district: { ar: form.district_ar.value, en: form.district_en.value },
      country: { ar: 'مصر', en: 'Egypt' },
      address: { ar: form.address_ar.value, en: form.address_en.value }
    },
    specs: {
      bedrooms: Number(form.bedrooms.value) || 3,
      bathrooms: Number(form.bathrooms.value) || 3,
      area_sqm: Number(form.area_sqm.value) || 0,
      floors: Number(form.floors.value) || 1
    },
    amenities: checkedAmenities,
    images: allImages,
    videos: allVideos,
    featured: form.featured.checked,
    badge: { ar: form.badge_ar.value, en: form.badge_en.value }
  };

  try {
    if (submitBtn) {
      submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جاري الحفظ...`;
    }

    const isEdit = Boolean(adminState.editingPropertyId);
    const endpoint = isEdit ? `/api/properties/${adminState.editingPropertyId}` : '/api/properties';
    const method = isEdit ? 'PUT' : 'POST';

    const res = await fetch(endpoint, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const json = await res.json();
    if (json.success) {
      showToast(isEdit ? 'تم تعديل العقار بالشيخ زايد بنجاح! ✅' : 'تم إضافة العقار بالشيخ زايد بنجاح! ✅', 'success');
      closeAdminModals();
      fetchAdminProperties();
      fetchStats();
    } else {
      showToast(json.message || 'خطأ في حفظ العقار', 'error');
    }
  } catch (err) {
    console.error('Failed to save property:', err);
    showToast('فشل الاتصال بالخادم. يرجى المحاولة مرة أخرى.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fas fa-save"></i> <span data-i18n="btn_save_property">حفظ العقار</span>`;
    }
  }
}

async function deleteProperty(propId) {
  if (!confirm(t('admin_delete_confirm'))) return;

  try {
    const res = await fetch(`/api/properties/${propId}`, { method: 'DELETE' });
    const json = await res.json();
    if (json.success) {
      showToast('تم حذف العقار بنجاح', 'success');
      fetchAdminProperties();
      fetchStats();
    }
  } catch (err) {
    console.error('Failed to delete property:', err);
  }
}

// ==========================================================================
// Database Tools: Export & Reset
// ==========================================================================
function exportDatabaseJSON() {
  const data = {
    properties: adminState.properties,
    viewings: adminState.viewings,
    inquiries: adminState.inquiries,
    exported_at: new Date().toISOString()
  };

  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `al_huda_zayed_backup_${Date.now()}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast('تم تحميل نسخة احتياطية من بيانات الشيخ زايد', 'success');
}

async function resetSampleDatabase() {
  if (!confirm('هل تريد بالتأكيد استعادة بيانات عقارات الشيخ زايد الافتراضية؟')) return;

  try {
    const res = await fetch('/api/reset', { method: 'POST' });
    const json = await res.json();
    if (json.success) {
      showToast('تمت استعادة بيانات الشيخ زايد بنجاح', 'success');
      loadAllAdminData();
    }
  } catch (err) {
    console.error('Failed to reset database:', err);
  }
}

function closeAdminModals() {
  document.querySelectorAll('.admin-modal-backdrop').forEach(modal => {
    modal.classList.remove('active');
  });
  // Reset upload state when closing
  uploadedFileUrls = [];
  pendingLocalFiles = [];
  const previewGrid = document.getElementById('mediaPreviewGrid');
  if (previewGrid) {
    previewGrid.innerHTML = '';
    previewGrid.style.display = 'none';
  }
  const fileInput = document.getElementById('mediaFileInput');
  if (fileInput) fileInput.value = '';
}

// ==========================================================================
// Helper: Format Price in EGP (Strictly Egyptian Pounds AR/EN)
// ==========================================================================
function formatPrice(amount) {
  if (typeof window.i18nState !== 'undefined' && typeof window.formatPrice === 'function' && window.formatPrice !== formatPrice) {
    return window.formatPrice(amount);
  }
  const lang = document.documentElement.lang || 'ar';
  if (!amount && amount !== 0) return (lang === 'ar' ? '0 ج.م' : '0 EGP');
  const num = Number(amount);
  if (isNaN(num)) return (lang === 'ar' ? '0 ج.م' : '0 EGP');

  if (lang === 'en') {
    if (num >= 1_000_000) {
      const millions = (num / 1_000_000).toFixed(2).replace(/\.?0+$/, '');
      return `${millions}M EGP`;
    }
    return `${num.toLocaleString('en-US')} EGP`;
  } else {
    if (num >= 1_000_000) {
      const millions = (num / 1_000_000).toFixed(2).replace(/\.?0+$/, '');
      return `${millions} مليون ج.م`;
    }
    return `${num.toLocaleString('ar-EG')} ج.م`;
  }
}

// ==========================================================================
// Helper: Get Bilingual Text (AR / EN based on current lang)
// ==========================================================================
function getPropText(obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  const lang = document.documentElement.lang || 'ar';
  return obj[lang] || obj.ar || obj.en || '';
}

// ==========================================================================
// Toast Notification System (for admin.html which doesn't load app.js)
// ==========================================================================
function showToast(message, type = 'gold') {
  // Remove existing toasts
  const existing = document.querySelectorAll('.admin-toast-notification');
  existing.forEach(t => t.remove());

  const colorMap = {
    success: { bg: 'rgba(16, 185, 129, 0.15)', border: 'rgba(16, 185, 129, 0.45)', color: '#34d399', icon: 'fa-check-circle' },
    error:   { bg: 'rgba(239, 68, 68, 0.15)',  border: 'rgba(239, 68, 68, 0.45)',  color: '#f87171', icon: 'fa-exclamation-circle' },
    warning: { bg: 'rgba(245, 158, 11, 0.15)', border: 'rgba(245, 158, 11, 0.45)', color: '#fbbf24', icon: 'fa-exclamation-triangle' },
    gold:    { bg: 'rgba(212, 175, 55, 0.15)', border: 'rgba(212, 175, 55, 0.45)', color: '#fbe6a2', icon: 'fa-star' }
  };
  const style = colorMap[type] || colorMap.gold;

  const toast = document.createElement('div');
  toast.className = 'admin-toast-notification';
  toast.style.cssText = `
    position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%);
    background: ${style.bg}; border: 1px solid ${style.border};
    backdrop-filter: blur(18px); color: ${style.color};
    padding: 0.9rem 1.6rem; border-radius: 14px;
    display: flex; align-items: center; gap: 0.65rem;
    font-size: 0.92rem; font-weight: 700;
    box-shadow: 0 12px 35px rgba(0,0,0,0.5);
    z-index: 99999; white-space: nowrap;
    animation: toastIn 0.35s cubic-bezier(0.22,1,0.36,1) forwards;
  `;
  toast.innerHTML = `<i class="fas ${style.icon}"></i> ${message}`;

  if (!document.querySelector('#admin-toast-keyframes')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'admin-toast-keyframes';
    styleEl.textContent = `
      @keyframes toastIn { from { opacity:0; transform: translateX(-50%) translateY(20px); } to { opacity:1; transform: translateX(-50%) translateY(0); } }
      @keyframes toastOut { from { opacity:1; } to { opacity:0; transform: translateX(-50%) translateY(20px); } }
    `;
    document.head.appendChild(styleEl);
  }

  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'toastOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ==========================================================================
// ✨ Local File Upload System (Drag & Drop + Click to Upload + Preview)
// ==========================================================================

// Track uploaded file server URLs and pending local files (not yet uploaded)
let uploadedFileUrls = [];
let pendingLocalFiles = [];

/**
 * Called when user selects files via <input type="file">
 */
function handleLocalFilesSelected(files) {
  if (!files || files.length === 0) return;
  addFilesToQueue(Array.from(files));
}

/**
 * Add files to the pending queue and render previews
 */
function addFilesToQueue(files) {
  const validFiles = files.filter(f => {
    const ext = f.name.split('.').pop().toLowerCase();
    return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'mp4', 'mov', 'webm'].includes(ext);
  });

  if (validFiles.length === 0) {
    showToast('الرجاء اختيار صور أو فيديوهات فقط (JPG, PNG, WEBP, MP4, MOV)', 'warning');
    return;
  }

  validFiles.forEach(file => {
    pendingLocalFiles.push(file);
    renderFilePreview(file, pendingLocalFiles.length - 1);
  });

  const previewGrid = document.getElementById('mediaPreviewGrid');
  if (previewGrid) previewGrid.style.display = 'grid';
}

/**
 * Render a single file preview card in the grid
 */
function renderFilePreview(file, index) {
  const previewGrid = document.getElementById('mediaPreviewGrid');
  if (!previewGrid) return;

  const card = document.createElement('div');
  card.className = 'media-preview-card';
  card.dataset.fileIndex = index;

  const isVideo = file.type.startsWith('video/');
  const objectUrl = URL.createObjectURL(file);

  if (isVideo) {
    card.innerHTML = `
      <video src="${objectUrl}" style="width:100%;height:100%;object-fit:cover;" muted></video>
      <div class="media-type-badge"><i class="fas fa-video"></i> فيديو</div>
      <button class="media-remove-btn" onclick="removeFilePreview(this, '${objectUrl}')" type="button">
        <i class="fas fa-times"></i>
      </button>
    `;
  } else {
    card.innerHTML = `
      <img src="${objectUrl}" alt="preview" style="width:100%;height:100%;object-fit:cover;" />
      <div class="media-type-badge"><i class="fas fa-image"></i> صورة</div>
      <button class="media-remove-btn" onclick="removeFilePreview(this, '${objectUrl}')" type="button">
        <i class="fas fa-times"></i>
      </button>
    `;
  }

  previewGrid.appendChild(card);
}

/**
 * Remove a file preview card from the grid
 */
function removeFilePreview(btn, objectUrl) {
  const card = btn.closest('.media-preview-card');
  const fileIndex = parseInt(card.dataset.fileIndex, 10);

  // Remove from pendingLocalFiles array
  if (!isNaN(fileIndex) && pendingLocalFiles[fileIndex]) {
    pendingLocalFiles[fileIndex] = null; // Mark as removed
  }

  URL.revokeObjectURL(objectUrl);
  card.remove();

  // Hide grid if empty
  const previewGrid = document.getElementById('mediaPreviewGrid');
  if (previewGrid && previewGrid.children.length === 0) {
    previewGrid.style.display = 'none';
  }
}

/**
 * Upload all pending local files to the server before saving property
 * Returns array of server-side URLs
 */
// Returns { images: [...], videos: [...] } separating uploaded server URLs by file type,
// matching the original File objects (order-preserving, same as multer's req.files order).
async function uploadPendingFiles() {
  const filesToUpload = pendingLocalFiles.filter(f => f !== null);
  if (filesToUpload.length === 0) return { images: [], videos: [] };

  const formData = new FormData();
  filesToUpload.forEach(file => {
    formData.append('media_files', file);
  });

  try {
    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData
    });
    const result = await response.json();
    if (result.success && Array.isArray(result.urls)) {
      showToast(`✅ تم رفع ${result.urls.length} ملف بنجاح`, 'success');

      const images = [];
      const videos = [];
      result.urls.forEach((url, idx) => {
        const originalFile = filesToUpload[idx];
        const isVideo = (originalFile && originalFile.type && originalFile.type.startsWith('video/'))
          || /\.(mp4|mov|webm|avi|mkv)$/i.test(url);
        if (isVideo) {
          videos.push(url);
        } else {
          images.push(url);
        }
      });
      return { images, videos };
    } else {
      showToast(result.message || 'فشل رفع الملفات', 'error');
      return { images: [], videos: [] };
    }
  } catch (err) {
    console.error('File upload error:', err);
    showToast('خطأ في الاتصال أثناء رفع الملفات', 'error');
    return { images: [], videos: [] };
  }
}

/**
 * Initialize Drag & Drop on the dropzone
 */
document.addEventListener('DOMContentLoaded', () => {
  const dropzone = document.getElementById('mediaDropzone');
  if (!dropzone) return;

  ['dragenter', 'dragover'].forEach(evt => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add('dragover');
    });
  });

  ['dragleave', 'dragend', 'drop'].forEach(evt => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove('dragover');
    });
  });

  dropzone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      addFilesToQueue(Array.from(files));
    }
  });
});
